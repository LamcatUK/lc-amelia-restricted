<?php
/**
 * Plugin Name: Amelia Restricted Access
 * Plugin URI: https://github.com/LamcatUK/lc-amelia-restricted
 * Description: Adds passcode protection for certain Amelia Events with category-based restrictions.
 * Version: 1.0.0
 * Author: Lamcat - DS
 * License: GPL v2 or later
 * Text Domain: amelia-restricted-access
 */

// Prevent direct access
if (!defined('ABSPATH')) {
    exit;
}

// Define plugin constants
define('ARA_PLUGIN_URL', plugin_dir_url(__FILE__));
define('ARA_PLUGIN_PATH', plugin_dir_path(__FILE__));
define('ARA_VERSION', '1.0.0');

/**
 * Main plugin class
 */
class AmeliaRestrictedAccess {
    
    /**
     * Constructor
     */
    public function __construct() {
        add_action('init', array($this, 'init'));
        register_activation_hook(__FILE__, array($this, 'activate'));
        register_deactivation_hook(__FILE__, array($this, 'deactivate'));
    }
    
    /**
     * Initialize the plugin
     */
    public function init() {
        // Load admin functionality
        if (is_admin()) {
            new ARA_Admin();
        }
        
        // Load frontend functionality
        if (!is_admin()) {
            new ARA_Frontend();
        }
        
        // Load AJAX handlers for both admin and frontend
        new ARA_Ajax();
    }
    
    /**
     * Plugin activation
     */
    public function activate() {
        // Add any activation logic here
        flush_rewrite_rules();
    }
    
    /**
     * Plugin deactivation
     */
    public function deactivate() {
        // Add any deactivation logic here
        flush_rewrite_rules();
    }
}

/**
 * Admin functionality
 */
class ARA_Admin {
    
    public function __construct() {
        // Add our own admin menu page with higher priority to run after Amelia
        add_action('admin_menu', array($this, 'add_admin_menu'), 999);
        add_action('admin_enqueue_scripts', array($this, 'enqueue_admin_scripts'));
        
        // AJAX handlers
        add_action('wp_ajax_ara_save_event_restriction', array($this, 'save_event_restriction'));
        add_action('wp_ajax_ara_get_event_restriction', array($this, 'get_event_restriction'));
        add_action('wp_ajax_ara_delete_event_restriction', array($this, 'delete_event_restriction'));
    }
    
    /**
     * Add admin menu page
     */
    public function add_admin_menu() {
        // Debug: Log available admin page hooks
        global $admin_page_hooks;
        error_log('ARA: Available admin page hooks: ' . print_r(array_keys($admin_page_hooks), true));
        
        // Try multiple possible Amelia parent slugs
        $possible_parents = array(
            'wpamelia-dashboard',
            'amelia',
            'wpamelia-events',
            'ameliabooking',
            'amelia-dashboard',
        );
        
        $parent_slug = null;
        
        // Check which Amelia parent exists
        foreach ($possible_parents as $slug) {
            if (isset($admin_page_hooks[$slug])) {
                $parent_slug = $slug;
                error_log('ARA: Found Amelia parent menu: ' . $parent_slug);
                break;
            }
        }
        
        // Fallback: try to find any Amelia menu
        if (!$parent_slug) {
            foreach ($admin_page_hooks as $slug => $hook) {
                if (strpos($slug, 'amelia') !== false || strpos($hook, 'amelia') !== false) {
                    $parent_slug = $slug;
                    error_log('ARA: Found Amelia-related menu: ' . $parent_slug);
                    break;
                }
            }
        }
        
        // If still no parent found, create as top-level menu
        if (!$parent_slug) {
            error_log('ARA: No Amelia parent found, creating top-level menu');
            add_menu_page(
                __('Event Restrictions', 'amelia-restricted-access'),
                __('Event Restrictions', 'amelia-restricted-access'),
                'manage_options',
                'amelia-event-restrictions',
                array($this, 'admin_page'),
                'dashicons-lock',
                30
            );
        } else {
            error_log('ARA: Adding submenu to: ' . $parent_slug);
            add_submenu_page(
                $parent_slug,
                __('Event Restrictions', 'amelia-restricted-access'),
                __('Event Restrictions', 'amelia-restricted-access'),
                'manage_options',
                'amelia-event-restrictions',
                array($this, 'admin_page')
            );
        }
    }    /**
     * Enqueue admin scripts
     */
    public function enqueue_admin_scripts($hook) {
        // Only enqueue on our admin page
        if ($hook === 'amelia_page_amelia-event-restrictions') {
            wp_enqueue_script('jquery');
            wp_enqueue_script(
                'ara-admin',
                ARA_PLUGIN_URL . 'ara-admin.js',
                array('jquery'),
                ARA_VERSION,
                true
            );
            wp_localize_script('ara-admin', 'araAdmin', array(
                'ajaxurl' => admin_url('admin-ajax.php'),
                'nonce' => wp_create_nonce('ara_admin_nonce'),
                'strings' => array(
                    'confirmDelete' => __('Are you sure you want to remove the restriction for this event?', 'amelia-restricted-access'),
                    'saved' => __('Settings saved successfully!', 'amelia-restricted-access'),
                    'error' => __('An error occurred. Please try again.', 'amelia-restricted-access')
                )
            ));
        }
    }
    
    /**
     * Admin page content
     */
    public function admin_page() {
        global $wpdb;
        
        // Get all Amelia events with dates from the periods table
        $amelia_events_table = $wpdb->prefix . 'amelia_events';
        $amelia_periods_table = $wpdb->prefix . 'amelia_events_periods';
        
        $events = $wpdb->get_results("
            SELECT DISTINCT 
                e.id, 
                e.name, 
                e.status,
                MIN(p.periodStart) as start_date,
                MAX(p.periodEnd) as end_date,
                COUNT(p.id) as period_count
            FROM $amelia_events_table e
            LEFT JOIN $amelia_periods_table p ON e.id = p.eventId
            GROUP BY e.id, e.name, e.status
            ORDER BY 
                CASE 
                    WHEN MIN(p.periodStart) IS NULL THEN 1 
                    ELSE 0 
                END,
                MIN(p.periodStart) ASC,
                e.name ASC
        ");
        
        // Get existing restrictions from options
        $restrictions = array();
        foreach ($events as $event) {
            $is_restricted = get_option('ara_event_' . $event->id . '_restricted');
            $access_code = get_option('ara_event_' . $event->id . '_code');
            if ($is_restricted) {
                $restrictions[$event->id] = (object) array(
                    'event_id' => $event->id,
                    'is_restricted' => true,
                    'access_code' => $access_code
                );
            }
        }
        
        ?>
        <div class="wrap">
            <h1><?php _e('Amelia Event Restrictions', 'amelia-restricted-access'); ?></h1>
            <p><?php _e('Manage access code restrictions for your Amelia events.', 'amelia-restricted-access'); ?></p>
            
            <?php if (empty($events)): ?>
                <div class="notice notice-warning">
                    <p><?php _e('No Amelia events found. Please create some events first.', 'amelia-restricted-access'); ?></p>
                </div>
            <?php else: ?>
                <!-- Search and Filter Controls -->
                <div class="tablenav top">
                    <div class="alignleft actions">
                        <input type="search" id="ara-event-search" placeholder="<?php esc_attr_e('Search events...', 'amelia-restricted-access'); ?>" />
                        <select id="ara-status-filter">
                            <option value=""><?php _e('All statuses', 'amelia-restricted-access'); ?></option>
                            <option value="visible"><?php _e('Visible', 'amelia-restricted-access'); ?></option>
                            <option value="hidden"><?php _e('Hidden', 'amelia-restricted-access'); ?></option>
                        </select>
                        <select id="ara-restriction-filter">
                            <option value=""><?php _e('All events', 'amelia-restricted-access'); ?></option>
                            <option value="restricted"><?php _e('Restricted only', 'amelia-restricted-access'); ?></option>
                            <option value="unrestricted"><?php _e('Unrestricted only', 'amelia-restricted-access'); ?></option>
                        </select>
                        <label style="margin-left: 15px;">
                            <input type="checkbox" id="ara-show-past-events" /> 
                            <?php _e('Show past events', 'amelia-restricted-access'); ?>
                        </label>
                        <button type="button" id="ara-clear-filters" class="button" style="margin-left: 15px;"><?php _e('Clear Filters', 'amelia-restricted-access'); ?></button>
                    </div>
                    <div class="tablenav-pages">
                        <span class="displaying-num" id="ara-results-count"></span>
                    </div>
                </div>
                
                <form id="ara-restrictions-form">
                    <table class="wp-list-table widefat fixed striped" id="ara-events-table">
                        <thead>
                            <tr>
                                <th class="sortable" data-sort="name">
                                    <?php _e('Event Name & Date', 'amelia-restricted-access'); ?>
                                    <span class="sorting-indicator"></span>
                                </th>
                                <th class="sortable" data-sort="status">
                                    <?php _e('Status', 'amelia-restricted-access'); ?>
                                    <span class="sorting-indicator"></span>
                                </th>
                                <th><?php _e('Restricted', 'amelia-restricted-access'); ?></th>
                                <th><?php _e('Access Code', 'amelia-restricted-access'); ?></th>
                                <th><?php _e('Actions', 'amelia-restricted-access'); ?></th>
                            </tr>
                        </thead>
                        <tbody>
                            <?php foreach ($events as $event): ?>
                                <?php
                                $restriction = isset($restrictions[$event->id]) ? $restrictions[$event->id] : null;
                                $is_restricted = $restriction && $restriction->is_restricted;
                                $current_code = $restriction ? $restriction->access_code : '';
                                
                                // Format date range for display
                                $date_display = '';
                                $is_past_event = false;
                                if ($event->start_date) {
                                    $start = date_create($event->start_date);
                                    $end = date_create($event->end_date);
                                    $now = new DateTime();
                                    
                                    // Check if event is in the past
                                    if ($end && $end < $now) {
                                        $is_past_event = true;
                                    }
                                    
                                    if ($start && $end) {
                                        if (date_format($start, 'Y-m-d') === date_format($end, 'Y-m-d')) {
                                            // Same day event
                                            $date_display = date_format($start, 'M j, Y');
                                        } else {
                                            // Multi-day event
                                            $date_display = date_format($start, 'M j') . ' - ' . date_format($end, 'M j, Y');
                                        }
                                        
                                        if ($event->period_count > 1) {
                                            $date_display .= ' <small>(' . sprintf(_n('%d session', '%d sessions', $event->period_count, 'amelia-restricted-access'), $event->period_count) . ')</small>';
                                        }
                                    }
                                } else {
                                    $date_display = '<em>' . __('No dates set', 'amelia-restricted-access') . '</em>';
                                }
                                ?>
                                <tr data-event-id="<?php echo esc_attr($event->id); ?>" 
                                    data-event-name="<?php echo esc_attr(strtolower($event->name)); ?>"
                                    data-event-status="<?php echo esc_attr($event->status); ?>"
                                    data-event-restricted="<?php echo $is_restricted ? 'yes' : 'no'; ?>"
                                    data-event-start-date="<?php echo esc_attr($event->start_date ? date('Y-m-d', strtotime($event->start_date)) : ''); ?>"
                                    data-event-is-past="<?php echo $is_past_event ? 'yes' : 'no'; ?>"
                                    class="<?php echo $is_past_event ? 'ara-past-event' : ''; ?>"
                                    style="<?php echo $is_past_event ? 'display: none;' : ''; ?>">
                                    <td>
                                        <strong><?php echo esc_html($event->name); ?></strong>
                                        <br>
                                        <span class="event-date"><?php echo $date_display; ?></span>
                                    </td>
                                    <td>
                                        <span class="event-status-<?php echo esc_attr($event->status); ?>">
                                            <?php echo esc_html(ucfirst($event->status)); ?>
                                        </span>
                                    </td>
                                    <td>
                                        <label>
                                            <input type="checkbox" 
                                                   class="restriction-toggle" 
                                                   data-event-id="<?php echo esc_attr($event->id); ?>"
                                                   <?php checked($is_restricted); ?> />
                                            <?php _e('Enable restriction', 'amelia-restricted-access'); ?>
                                        </label>
                                    </td>
                                    <td>
                                        <input type="text" 
                                               class="access-code-input" 
                                               data-event-id="<?php echo esc_attr($event->id); ?>"
                                               value="<?php echo esc_attr($current_code); ?>"
                                               placeholder="<?php echo $is_restricted ? __('Enter new code to change', 'amelia-restricted-access') : __('Enter access code', 'amelia-restricted-access'); ?>"
                                               <?php echo $is_restricted ? '' : 'disabled'; ?> />
                                    </td>
                                    <td>
                                        <button type="button" 
                                                class="button button-primary save-restriction" 
                                                data-event-id="<?php echo esc_attr($event->id); ?>">
                                            <?php _e('Save', 'amelia-restricted-access'); ?>
                                        </button>
                                        <?php if ($is_restricted): ?>
                                            <button type="button" 
                                                    class="button button-secondary remove-restriction" 
                                                    data-event-id="<?php echo esc_attr($event->id); ?>">
                                                <?php _e('Remove', 'amelia-restricted-access'); ?>
                                            </button>
                                        <?php endif; ?>
                                    </td>
                                </tr>
                            <?php endforeach; ?>
                        </tbody>
                    </table>
                </form>
                
                <div id="ara-message" style="display: none; margin-top: 15px;"></div>
            <?php endif; ?>
            
            <style>
                /* Status indicators */
                .event-status-visible { color: #46b450; font-weight: bold; }
                .event-status-hidden { color: #dc3232; font-weight: bold; }
                
                /* Input styling */
                .access-code-input { width: 200px; }
                .restriction-toggle:checked + span { font-weight: bold; }
                
                /* Event date styling */
                .event-date { 
                    color: #666; 
                    font-size: 0.9em; 
                    font-style: italic;
                }
                
                /* Search and filter controls */
                .tablenav input[type="search"], 
                .tablenav select {
                    margin-right: 10px;
                }
                
                #ara-event-search {
                    width: 250px;
                }
                
                /* Sortable headers */
                .sortable {
                    cursor: pointer;
                    position: relative;
                    padding-right: 20px !important;
                }
                
                .sortable:hover {
                    background-color: #f1f1f1;
                }
                
                .sorting-indicator {
                    position: absolute;
                    right: 8px;
                    top: 50%;
                    transform: translateY(-50%);
                    opacity: 0.3;
                }
                
                .sortable.asc .sorting-indicator:after {
                    content: "▲";
                    opacity: 1;
                }
                
                .sortable.desc .sorting-indicator:after {
                    content: "▼";
                    opacity: 1;
                }
                
                .sortable:not(.asc):not(.desc) .sorting-indicator:after {
                    content: "⇅";
                }
                
                /* Message styling */
                #ara-message { 
                    padding: 10px; 
                    border-radius: 4px; 
                }
                #ara-message.success { 
                    background: #d4edda; 
                    border: 1px solid #c3e6cb; 
                    color: #155724; 
                }
                #ara-message.error { 
                    background: #f8d7da; 
                    border: 1px solid #f5c6cb; 
                    color: #721c24; 
                }
                
                /* Hidden rows */
                .ara-hidden {
                    display: none !important;
                }
                
                /* Results count */
                .displaying-num {
                    font-style: italic;
                    color: #666;
                }
                
                /* Past events styling */
                .ara-past-event {
                    opacity: 0.7;
                }
                
                .ara-past-event td {
                    color: #888;
                }
                
                .ara-show-past-toggle {
                    margin-left: 20px;
                }
                
                .ara-show-past-toggle label {
                    font-weight: normal;
                }
            </style>
        </div>
        <?php
    }
    
    /**
     * Check if current page is Amelia event administration
     */
    private function is_amelia_event_page() {
        // Check for Amelia admin pages
        if (isset($_GET['page']) && strpos($_GET['page'], 'amelia') !== false) {
            return true;
        }
        
        // Check for Amelia in the URL or other indicators
        if (isset($_GET['page']) && $_GET['page'] === 'wpamelia-events') {
            return true;
        }
        
        return false;
    }
    
    /**
     * Render the admin interface for Amelia events
     */
    public function render_admin_interface() {
        ?>
        <script>
        jQuery(document).ready(function($) {
            // Add our restriction settings to Amelia's event interface
            if ($('.amelia-page-wrapper').length > 0) {
                var restrictionHTML = `
                    <div id="ara-restriction-settings" style="margin: 20px 0; padding: 15px; border: 1px solid #ddd; border-radius: 4px; background: #f9f9f9;">
                        <h3><?php _e('Access Restriction Settings', 'amelia-restricted-access'); ?></h3>
                        <div style="margin: 10px 0;">
                            <label>
                                <input type="checkbox" id="ara-is-restricted" /> 
                                <?php _e('Enable access code protection for this event', 'amelia-restricted-access'); ?>
                            </label>
                        </div>
                        <div id="ara-access-code-field" style="margin: 10px 0; display: none;">
                            <label for="ara-access-code"><?php _e('Access Code:', 'amelia-restricted-access'); ?></label><br>
                            <input type="text" id="ara-access-code" style="width: 200px; margin-top: 5px;" placeholder="<?php _e('Enter access code', 'amelia-restricted-access'); ?>" />
                            <p style="font-size: 12px; color: #666; margin: 5px 0 0 0;"><?php _e('Users will need to enter this code to book the event.', 'amelia-restricted-access'); ?></p>
                        </div>
                    </div>
                `;
                
                // Try to add to different locations in Amelia's interface
                if ($('.amelia-content-header').length > 0) {
                    $('.amelia-content-header').after(restrictionHTML);
                } else if ($('.am-dialog-scrollable').length > 0) {
                    $('.am-dialog-scrollable').prepend(restrictionHTML);
                } else if ($('.amelia-page-wrapper .amelia-content').length > 0) {
                    $('.amelia-page-wrapper .amelia-content').prepend(restrictionHTML);
                }
                
                // Handle checkbox toggle
                $('#ara-is-restricted').change(function() {
                    if ($(this).is(':checked')) {
                        $('#ara-access-code-field').show();
                    } else {
                        $('#ara-access-code-field').hide();
                    }
                });
                
                // Load existing settings when event is loaded
                ara_loadEventRestriction();
                
                // Save settings when Amelia saves event
                $(document).on('click', '.am-button-primary', function() {
                    ara_saveEventRestriction();
                });
            }
        });
        
        function ara_loadEventRestriction() {
            // Try to get event ID from Amelia's interface
            var eventId = ara_getEventIdFromAmelia();
            if (eventId) {
                jQuery.ajax({
                    url: '<?php echo admin_url('admin-ajax.php'); ?>',
                    type: 'POST',
                    data: {
                        action: 'ara_get_event_restriction',
                        event_id: eventId,
                        nonce: '<?php echo wp_create_nonce('ara_admin_nonce'); ?>'
                    },
                    success: function(response) {
                        if (response.success && response.data) {
                            jQuery('#ara-is-restricted').prop('checked', response.data.is_restricted);
                            if (response.data.is_restricted) {
                                jQuery('#ara-access-code-field').show();
                                // Don't load the actual code for security
                            }
                        }
                    }
                });
            }
        }
        
        function ara_saveEventRestriction() {
            var eventId = ara_getEventIdFromAmelia();
            if (eventId) {
                var isRestricted = jQuery('#ara-is-restricted').is(':checked');
                var accessCode = jQuery('#ara-access-code').val();
                
                jQuery.ajax({
                    url: '<?php echo admin_url('admin-ajax.php'); ?>',
                    type: 'POST',
                    data: {
                        action: 'ara_save_event_restriction',
                        event_id: eventId,
                        is_restricted: isRestricted ? 1 : 0,
                        access_code: accessCode,
                        nonce: '<?php echo wp_create_nonce('ara_admin_nonce'); ?>'
                    }
                });
            }
        }
        
        function ara_getEventIdFromAmelia() {
            // Try multiple methods to get event ID from Amelia's interface
            var eventId = null;
            
            // Method 1: Check URL parameters
            var urlParams = new URLSearchParams(window.location.search);
            eventId = urlParams.get('eventId') || urlParams.get('id');
            
            // Method 2: Check Amelia's Vue data
            if (!eventId && window.ameliaApiSettings && window.ameliaApiSettings.entities) {
                if (window.ameliaApiSettings.entities.event && window.ameliaApiSettings.entities.event.id) {
                    eventId = window.ameliaApiSettings.entities.event.id;
                }
            }
            
            // Method 3: Look for data attributes in the DOM
            if (!eventId) {
                var $eventElement = jQuery('[data-event-id]').first();
                if ($eventElement.length) {
                    eventId = $eventElement.data('event-id');
                }
            }
            
            return eventId;
        }
        </script>
        <?php
    }
    
    /**
     * Save event restriction via AJAX
     */
    public function save_event_restriction() {
        // Verify nonce
        if (!wp_verify_nonce($_POST['nonce'], 'ara_admin_nonce')) {
            wp_die('Security check failed');
        }
        
        $event_id = intval($_POST['event_id']);
        $is_restricted = intval($_POST['is_restricted']);
        $access_code = sanitize_text_field($_POST['access_code']);
        
        // Save to options table using event ID
        if ($is_restricted && !empty($access_code)) {
            // Store plaintext code (not hashed) for admin display
            update_option('ara_event_' . $event_id . '_restricted', '1');
            update_option('ara_event_' . $event_id . '_code', $access_code);
        } else {
            delete_option('ara_event_' . $event_id . '_restricted');
            delete_option('ara_event_' . $event_id . '_code');
        }
        
        wp_send_json_success();
    }
    
    /**
     * Get event restriction via AJAX
     */
    public function get_event_restriction() {
        // Verify nonce
        if (!wp_verify_nonce($_POST['nonce'], 'ara_admin_nonce')) {
            wp_die('Security check failed');
        }
        
        $event_id = intval($_POST['event_id']);
        
        $is_restricted = get_option('ara_event_' . $event_id . '_restricted', '0');
        $has_code = !empty(get_option('ara_event_' . $event_id . '_code', ''));
        
        wp_send_json_success(array(
            'is_restricted' => ($is_restricted && $has_code)
        ));
    }
    
    /**
     * Delete event restriction via AJAX
     */
    public function delete_event_restriction() {
        // Verify nonce
        if (!wp_verify_nonce($_POST['nonce'], 'ara_admin_nonce')) {
            wp_send_json_error(array('message' => 'Security check failed'));
        }
        
        $event_id = intval($_POST['event_id']);
        
        if (!$event_id) {
            wp_send_json_error(array('message' => 'Invalid event ID'));
        }
        
        // Delete from options
        $deleted_restricted = delete_option('ara_event_' . $event_id . '_restricted');
        $deleted_code = delete_option('ara_event_' . $event_id . '_code');
        
        if ($deleted_restricted || $deleted_code) {
            wp_send_json_success();
        } else {
            wp_send_json_error(array('message' => 'Database error'));
        }
    }
}

/**
 * Frontend functionality
 */
class ARA_Frontend {
    
    public function __construct() {
        add_action('wp_enqueue_scripts', array($this, 'enqueue_frontend_scripts'));
        add_action('wp_footer', array($this, 'output_access_modal'));
    }
    
    /**
     * Enqueue frontend scripts and styles
     */
    public function enqueue_frontend_scripts() {
        // Only enqueue on pages that might have Amelia events
        if ($this->should_load_frontend_assets()) {
            wp_enqueue_script('jquery');
            
            wp_enqueue_script(
                'ara-frontend',
                ARA_PLUGIN_URL . 'assets/js/ara-frontend.js',
                array('jquery'),
                ARA_VERSION,
                true
            );
            
            // Enqueue debug helper in development
            if (defined('WP_DEBUG') && WP_DEBUG) {
                wp_enqueue_script(
                    'ara-debug',
                    ARA_PLUGIN_URL . 'assets/js/ara-debug.js',
                    array('jquery'),
                    ARA_VERSION,
                    true
                );
            }
            
            wp_enqueue_style(
                'ara-frontend',
                ARA_PLUGIN_URL . 'assets/css/ara-frontend.css',
                array(),
                ARA_VERSION
            );
            
            // Localize script for AJAX
            wp_localize_script('ara-frontend', 'ara_ajax', array(
                'ajax_url' => admin_url('admin-ajax.php'),
                'nonce' => wp_create_nonce('ara_frontend_nonce'),
                'messages' => array(
                    'title' => __('Access Code Required', 'amelia-restricted-access'),
                    'message' => __('Please enter the access code to book this event:', 'amelia-restricted-access'),
                    'placeholder' => __('Access Code', 'amelia-restricted-access'),
                    'submit' => __('Verify', 'amelia-restricted-access'),
                    'cancel' => __('Cancel', 'amelia-restricted-access'),
                    'invalid' => __('Invalid access code. Please try again.', 'amelia-restricted-access'),
                    'error' => __('An error occurred. Please try again.', 'amelia-restricted-access'),
                    'verifying' => __('Verifying...', 'amelia-restricted-access')
                )
            ));
        }
    }
    
    /**
     * Determine if frontend assets should be loaded
     */
    private function should_load_frontend_assets() {
        // Load on all pages since Amelia shortcodes can be anywhere
        // In production, you might want to be more selective
        return true;
    }
    
    /**
     * Output the access code modal HTML
     */
    public function output_access_modal() {
        if ($this->should_load_frontend_assets()) {
            ?>
            <div id="ara-access-modal" class="ara-modal" style="display: none;">
                <div class="ara-modal-content">
                    <div class="ara-modal-header">
                        <h3 id="ara-modal-title"></h3>
                        <span class="ara-close">&times;</span>
                    </div>
                    <div class="ara-modal-body">
                        <p id="ara-modal-message"></p>
                        <div id="ara-error-message" class="ara-error" style="display: none;"></div>
                        <form id="ara-access-form">
                            <input type="text" id="ara-access-code-input" placeholder="" required>
                            <div class="ara-modal-buttons">
                                <button type="submit" id="ara-submit-btn" class="ara-btn ara-btn-primary"></button>
                                <button type="button" id="ara-cancel-btn" class="ara-btn ara-btn-secondary"></button>
                            </div>
                        </form>
                    </div>
                </div>
            </div>
            <?php
        }
    }
}

/**
 * AJAX functionality
 */
class ARA_Ajax {
    
    public function __construct() {
        // Frontend AJAX handlers
        add_action('wp_ajax_ara_verify_access_code', array($this, 'verify_access_code'));
        add_action('wp_ajax_nopriv_ara_verify_access_code', array($this, 'verify_access_code'));
        
        add_action('wp_ajax_ara_check_event_restriction', array($this, 'check_event_restriction'));
        add_action('wp_ajax_nopriv_ara_check_event_restriction', array($this, 'check_event_restriction'));
        
        add_action('wp_ajax_ara_clear_verification', array($this, 'clear_verification'));
        add_action('wp_ajax_nopriv_ara_clear_verification', array($this, 'clear_verification'));
        
        add_action('wp_ajax_ara_find_event_by_title', array($this, 'find_event_by_title'));
        add_action('wp_ajax_nopriv_ara_find_event_by_title', array($this, 'find_event_by_title'));
        
        add_action('wp_ajax_ara_list_all_events', array($this, 'list_all_events'));
        add_action('wp_ajax_nopriv_ara_list_all_events', array($this, 'list_all_events'));
    }
    
    /**
     * Verify access code for an event
     */
    public function verify_access_code() {
        // Verify nonce
        if (!wp_verify_nonce($_POST['nonce'], 'ara_frontend_nonce')) {
            wp_send_json_error(array('message' => 'Security check failed'));
        }
        
        $event_id = intval($_POST['event_id']);
        $access_code = sanitize_text_field($_POST['access_code']);
        
        if (!$event_id || empty($access_code)) {
            wp_send_json_error(array('message' => 'Invalid parameters'));
        }
        
        // Get the stored code from options
        $is_restricted = get_option('ara_event_' . $event_id . '_restricted');
        $stored_code = get_option('ara_event_' . $event_id . '_code');
        
        if (!$is_restricted || !$stored_code) {
            wp_send_json_error(array('message' => 'Event not found or not restricted'));
        }
        
        // Verify the code (plaintext comparison)
        if ($access_code === $stored_code) {
            // Store verification in session
            if (!session_id()) {
                session_start();
            }
            $_SESSION['ara_verified_events'] = $_SESSION['ara_verified_events'] ?? array();
            $_SESSION['ara_verified_events'][] = $event_id;
            $_SESSION['ara_verified_events'] = array_unique($_SESSION['ara_verified_events']);
            
            wp_send_json_success(array('message' => 'Access granted'));
        } else {
            wp_send_json_error(array('message' => 'Invalid access code'));
        }
    }
    
    /**
     * Check if an event is restricted
     */
    public function check_event_restriction() {
        // Verify nonce
        if (!wp_verify_nonce($_POST['nonce'], 'ara_frontend_nonce')) {
            wp_send_json_error(array('message' => 'Security check failed'));
        }
        
        $event_id = intval($_POST['event_id']);
        
        if (!$event_id) {
            wp_send_json_error(array('message' => 'Invalid event ID'));
        }
        
        // Check if event is restricted using options
        $is_restricted = get_option('ara_event_' . $event_id . '_restricted');
        
        // Check if user already verified this event in session
        $is_verified = false;
        if (!session_id()) {
            session_start();
        }
        if (isset($_SESSION['ara_verified_events']) && in_array($event_id, $_SESSION['ara_verified_events'])) {
            $is_verified = true;
        }
        
        wp_send_json_success(array(
            'is_restricted' => (bool)$is_restricted,
            'is_verified' => $is_verified
        ));
    }
    
    /**
     * Clear verification for an event (when modal is dismissed)
     */
    public function clear_verification() {
        // Verify nonce
        if (!wp_verify_nonce($_POST['nonce'], 'ara_frontend_nonce')) {
            wp_send_json_error(array('message' => 'Security check failed'));
        }
        
        $event_id = intval($_POST['event_id']);
        
        if (!$event_id) {
            wp_send_json_error(array('message' => 'Invalid event ID'));
        }
        
        // Clear verification from session
        if (!session_id()) {
            session_start();
        }
        
        if (isset($_SESSION['ara_verified_events'])) {
            $_SESSION['ara_verified_events'] = array_diff($_SESSION['ara_verified_events'], array($event_id));
        }
        
        wp_send_json_success(array('message' => 'Verification cleared'));
    }
    
    /**
     * Find event ID by title (for calendar modals)
     */
    public function find_event_by_title() {
        // Verify nonce
        if (!wp_verify_nonce($_POST['nonce'], 'ara_frontend_nonce')) {
            wp_send_json_error(array('message' => 'Security check failed'));
        }
        
        $title = sanitize_text_field($_POST['title']);
        
        if (!$title) {
            wp_send_json_error(array('message' => 'Invalid title'));
        }
        
        global $wpdb;
        
        // Search in Amelia events table with exact match first
        $event = $wpdb->get_row($wpdb->prepare(
            "SELECT id, name FROM {$wpdb->prefix}amelia_events WHERE name = %s LIMIT 1",
            $title
        ));
        
        // If no exact match, try partial match
        if (!$event) {
            $event = $wpdb->get_row($wpdb->prepare(
                "SELECT id, name FROM {$wpdb->prefix}amelia_events WHERE name LIKE %s LIMIT 1",
                '%' . $wpdb->esc_like($title) . '%'
            ));
        }
        
        if ($event) {
            error_log("ARA: Found event by title - ID: {$event->id}, Name: {$event->name}, Search: {$title}");
            wp_send_json_success(array('event_id' => $event->id, 'event_name' => $event->name));
        } else {
            error_log("ARA: No event found for title: {$title}");
            wp_send_json_error(array('message' => 'Event not found'));
        }
    }
    
    /**
     * List all events for debugging
     */
    public function list_all_events() {
        // Verify nonce
        if (!wp_verify_nonce($_POST['nonce'], 'ara_frontend_nonce')) {
            wp_send_json_error(array('message' => 'Security check failed'));
        }
        
        global $wpdb;
        
        // Get all events from Amelia
        $events = $wpdb->get_results(
            "SELECT id, name FROM {$wpdb->prefix}amelia_events ORDER BY id"
        );
        
        if ($events) {
            wp_send_json_success(array('events' => $events));
        } else {
            wp_send_json_error(array('message' => 'No events found'));
        }
    }
}

// Initialize the plugin
new AmeliaRestrictedAccess();
