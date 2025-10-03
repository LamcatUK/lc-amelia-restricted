<?php
/**
 * Plugin Name: Amelia Restricted Access
 * Plugin URI: https://example.com
 * Description: Adds passcode protection for certain Amelia Events with category-based restrictions.
 * Version: 1.0.0
 * Author: Your Name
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
        
        // Get all Amelia events
        $amelia_events_table = $wpdb->prefix . 'amelia_events';
        $events = $wpdb->get_results("SELECT id, name, status FROM $amelia_events_table ORDER BY name");
        
        // Get existing restrictions
        $restrictions_table = $wpdb->prefix . 'amelia_restricted_access';
        $restrictions = $wpdb->get_results("SELECT * FROM $restrictions_table", OBJECT_K);
        
        ?>
        <div class="wrap">
            <h1><?php _e('Amelia Event Restrictions', 'amelia-restricted-access'); ?></h1>
            <p><?php _e('Manage access code restrictions for your Amelia events.', 'amelia-restricted-access'); ?></p>
            
            <?php if (empty($events)): ?>
                <div class="notice notice-warning">
                    <p><?php _e('No Amelia events found. Please create some events first.', 'amelia-restricted-access'); ?></p>
                </div>
            <?php else: ?>
                <form id="ara-restrictions-form">
                    <table class="wp-list-table widefat fixed striped">
                        <thead>
                            <tr>
                                <th><?php _e('Event Name', 'amelia-restricted-access'); ?></th>
                                <th><?php _e('Status', 'amelia-restricted-access'); ?></th>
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
                                ?>
                                <tr data-event-id="<?php echo esc_attr($event->id); ?>">
                                    <td><strong><?php echo esc_html($event->name); ?></strong></td>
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
                                        <input type="password" 
                                               class="access-code-input" 
                                               data-event-id="<?php echo esc_attr($event->id); ?>"
                                               placeholder="<?php echo $is_restricted ? __('Code is set - enter new to change', 'amelia-restricted-access') : __('Enter access code', 'amelia-restricted-access'); ?>"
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
                .event-status-visible { color: #46b450; }
                .event-status-hidden { color: #dc3232; }
                .access-code-input { width: 200px; }
                .restriction-toggle:checked + span { font-weight: bold; }
                #ara-message { padding: 10px; border-radius: 4px; }
                #ara-message.success { background: #d4edda; border: 1px solid #c3e6cb; color: #155724; }
                #ara-message.error { background: #f8d7da; border: 1px solid #f5c6cb; color: #721c24; }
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
            $hashed_code = wp_hash_password($access_code);
            update_option('ara_event_' . $event_id . '_restricted', '1');
            update_option('ara_event_' . $event_id . '_code', $hashed_code);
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
        
        global $wpdb;
        $table_name = $wpdb->prefix . 'amelia_restricted_access';
        
        $result = $wpdb->delete(
            $table_name,
            array('event_id' => $event_id),
            array('%d')
        );
        
        if ($result !== false) {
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
                ARA_PLUGIN_URL . 'ara-frontend.js',
                array('jquery'),
                ARA_VERSION,
                true
            );
            
            wp_enqueue_style(
                'ara-frontend',
                ARA_PLUGIN_URL . 'ara-frontend.css',
                array(),
                ARA_VERSION
            );
            
            // Localize script for AJAX
            wp_localize_script('ara-frontend', 'araAjax', array(
                'ajaxurl' => admin_url('admin-ajax.php'),
                'nonce' => wp_create_nonce('ara_frontend_nonce'),
                'strings' => array(
                    'accessCodeRequired' => __('Access Code Required', 'amelia-restricted-access'),
                    'enterAccessCode' => __('Please enter the access code to book this event:', 'amelia-restricted-access'),
                    'accessCode' => __('Access Code', 'amelia-restricted-access'),
                    'verify' => __('Verify', 'amelia-restricted-access'),
                    'cancel' => __('Cancel', 'amelia-restricted-access'),
                    'invalidCode' => __('Invalid access code. Please try again.', 'amelia-restricted-access'),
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
        
        global $wpdb;
        $table_name = $wpdb->prefix . 'amelia_restricted_access';
        
        // Get the stored hash for this event
        $stored_hash = $wpdb->get_var(
            $wpdb->prepare(
                "SELECT access_code FROM $table_name WHERE event_id = %d AND is_restricted = 1",
                $event_id
            )
        );
        
        if (!$stored_hash) {
            wp_send_json_error(array('message' => 'Event not found or not restricted'));
        }
        
        // Verify the password
        if (wp_check_password($access_code, $stored_hash)) {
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
        
        global $wpdb;
        $table_name = $wpdb->prefix . 'amelia_restricted_access';
        
        $is_restricted = $wpdb->get_var(
            $wpdb->prepare(
                "SELECT is_restricted FROM $table_name WHERE event_id = %d",
                $event_id
            )
        );
        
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
}

// Initialize the plugin
new AmeliaRestrictedAccess();
