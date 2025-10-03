# Amelia Restricted Access Plugin

A WordPress mini-plugin that adds passcode protection for certain Amelia Events.

## Features

- **Admin Interface**: Add access codes to Amelia Events via a meta box
- **Frontend Protection**: Intercepts Amelia booking flows for restricted events
- **Secure Validation**: Server-side code verification with WordPress nonces
- **Session Management**: Verified access persists for the user session
- **Responsive Modal**: Clean, accessible modal interface for code entry
- **Amelia Integration**: Works with various Amelia shortcodes and booking widgets

## Installation

1. Upload the plugin folder to `/wp-content/plugins/`
2. Activate the plugin through the 'Plugins' menu in WordPress
3. The plugin will automatically detect Amelia event post types

## Usage

### Setting Up Restrictions

1. Go to **Amelia → Event Restrictions** in your WordPress admin (this appears as a submenu under Amelia)
2. You'll see a table listing all your Amelia events
3. For any event you want to restrict:
   - Check "**Enable restriction**" 
   - Enter your desired access code in the "**Access Code**" field
   - Click "**Save**"
4. To remove a restriction, click the "**Remove**" button next to the event

### Admin Interface Features

- **Event Overview**: See all Amelia events with their current status
- **Individual Management**: Set restrictions per event with unique access codes
- **Real-time Updates**: Save/remove restrictions instantly via AJAX
- **Security**: All access codes are hashed and stored securely
- **User-Friendly**: Clear interface showing restriction status and options

### Frontend Behavior

The plugin works with Amelia shortcodes like `[ameliaevents]`, `[ameliabooking]`, etc. When users interact with events displayed in these shortcodes:

1. Users browse events normally within the Amelia shortcode interface
2. When they attempt to book a restricted event by clicking "Continue" or booking buttons
3. The plugin intercepts the booking process and shows a modal requesting an access code
4. Upon entering the correct code, the modal closes and booking continues normally
5. Invalid codes show an error message allowing retry
6. Verified access persists for 1 hour in their session

**Note**: The plugin automatically detects Amelia content loaded via shortcodes and AJAX, so it works seamlessly with Amelia's dynamic event listings and booking widgets.

## Technical Details

### Security Features

- Access codes are hashed using WordPress password functions
- All verification happens server-side via AJAX
- WordPress nonces protect against CSRF attacks
- Codes are never exposed in client-side JavaScript
- Session-based verification with expiration

### File Structure

```
```
lc-amelia-restricted/
├── amelia-restricted-access.php    # Main plugin file with all classes
├── ara-frontend.js                 # Frontend JavaScript for modal and verification
├── ara-frontend.css               # Modal and UI styling
├── ara-admin.js                   # Admin interface JavaScript
└── README.md                      # This documentation
```
```

### Classes

- `AmeliaRestrictedAccess`: Main plugin class
- `ARA_Admin`: Admin interface and meta box handling
- `ARA_Frontend`: Frontend script enqueuing and modal HTML
- `ARA_Ajax`: AJAX handlers for code verification

### Hooks & Filters

- `ara_amelia_post_types`: Filter to modify supported post types

### AJAX Endpoints

- `ara_verify_code`: Verify entered access code
- `ara_get_event_restriction`: Check if event is restricted

## Browser Support

- Modern browsers with ES5+ support
- Responsive design for mobile devices
- Accessibility features (keyboard navigation, screen readers)
- High contrast and dark mode support

## Requirements

- WordPress 5.0+
- Amelia Booking Plugin
- jQuery (included with WordPress)

## Customization

### Styling

Modify `assets/css/ara-frontend.css` to customize the modal appearance.

### Post Types

Add support for custom post types:

```php
add_filter('ara_amelia_post_types', function($post_types) {
    $post_types[] = 'your_custom_post_type';
    return $post_types;
});
```

### Messages

All user-facing text is localized and can be translated using WordPress translation functions.

## Troubleshooting

### Modal Not Appearing

1. Verify the page contains Amelia shortcodes (`[ameliaevents]`, `[ameliabooking]`, etc.)
2. Check that the specific event has restricted access enabled in the admin
3. Ensure the event is being displayed within the Amelia shortcode interface
4. Check browser console for JavaScript errors
5. Verify the event ID is being detected (see Event ID Detection methods above)

### Can't Find "Access Restriction Settings" Section

If you don't see the restriction settings when editing events:

1. **Check Amelia Installation**: Ensure Amelia plugin is active and events exist
2. **Admin Page Detection**: The plugin looks for Amelia's admin pages and injects the interface
3. **Clear Browser Cache**: Try refreshing the page or clearing browser cache
4. **Plugin Activation**: Verify this plugin is activated in WordPress admin
5. **JavaScript Errors**: Check browser console for any JavaScript errors that might prevent the interface from loading
6. **Amelia Version Compatibility**: The plugin is designed to work with Amelia's standard admin interface

**If the interface still doesn't appear:**
- The plugin automatically detects Amelia's event edit pages
- It injects the restriction settings using JavaScript
- Try disabling other plugins temporarily to check for conflicts

### Access Code Not Working

1. Ensure the code was saved properly in the admin
2. Check that the event ID is being detected correctly within the shortcode
3. Verify AJAX requests are reaching the server (check Network tab in browser dev tools)
4. Confirm the correct event is being processed

### Button Interception Issues

The plugin uses multiple methods to detect Amelia buttons within shortcode content. If buttons aren't being intercepted:

1. Check if Amelia is using custom button selectors not covered by the plugin
2. The plugin includes a mutation observer for dynamically loaded content (common with Amelia)
3. Event ID detection tries multiple fallback methods for shortcode scenarios
4. Verify the Amelia shortcode is rendering properly before testing restrictions

## Development

### Adding New Button Selectors

Edit the `selectors` array in `ara-frontend.js`:

```javascript
var selectors = [
    '[data-amelia-js-continue]',
    '.amelia-btn-book',
    '.your-custom-selector'  // Add custom selectors here
];
```

### Event ID Detection

The plugin tries multiple methods to find event IDs from within Amelia shortcodes:
- Data attributes on buttons/containers (`data-event-id`, `data-amelia-event-id`)
- Hidden form inputs within the Amelia interface
- Amelia JavaScript objects (`window.ameliaBooking.eventId`)
- URL parameters (`ameliaEventId`, `eventId`)
- DOM content analysis within Amelia containers
- Script tag content within Amelia shortcode output

This multi-layered approach ensures the plugin works with various Amelia configurations and versions.

## License

GPL v2 or later

## Support

For issues related to this plugin, check:
1. WordPress error logs
2. Browser developer console
3. Amelia plugin compatibility
4. Server AJAX response status