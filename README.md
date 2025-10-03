# Amelia Restricted Access Plugin

A WordPress mini-plugin that adds passcode protection for certain Amelia Events.

# Amelia Restricted Access Plugin

A WordPress mini-plugin that adds passcode protection for certain Amelia Events.

## Features

### Admin Interface

- **Comprehensive Event Management**: Dedicated admin page under "Amelia → Event Restrictions"
- **Search & Filter**: Find events quickly with real-time search and status filters
- **Past Events Management**: Option to hide/show past events with date-based filtering
- **Plaintext Code Display**: View access codes directly in the admin interface
- **Event Date Integration**: Event dates displayed alongside event names for easy identification
- **Bulk Management**: Efficient table interface for managing multiple event restrictions
- **Real-time Updates**: Save/remove restrictions instantly via AJAX

### Frontend Protection

- **Universal Coverage**: Works with all Amelia booking interfaces (event lists, calendar modals, booking widgets)
- **Calendar Modal Support**: Advanced event detection for Amelia calendar modal popups
- **Sequential Verification**: Proper state management for multiple verification attempts
- **Session Persistence**: Verified access persists for the user session
- **High Z-Index Modal**: Ensures access code modal appears above all Amelia modals
- **Responsive Design**: Clean, accessible modal interface for all devices

### Security & Integration

- **Server-side Validation**: All code verification happens securely on the server
- **WordPress Nonces**: CSRF protection for all AJAX requests
- **Session Management**: Secure session-based verification with expiration
- **Amelia Integration**: Deep integration with Amelia's database and frontend frameworks

## Installation

1. Upload the plugin folder to `/wp-content/plugins/`
2. Activate the plugin through the 'Plugins' menu in WordPress
3. The plugin will automatically detect Amelia event post types

## Usage

### Setting Up Restrictions

1. Go to **Amelia → Event Restrictions** in your WordPress admin
2. Use the **search bar** to find specific events or apply **filters** to show:
   - All events, restricted only, or unrestricted only
   - Current events, past events, or both
3. For any event you want to restrict:
   - Check "**Enable restriction**"
   - Enter your desired access code in the "**Access Code**" field (displayed in plaintext)
   - Click "**Save**"
4. To remove a restriction, click the "**Remove**" button next to the event
5. Use "**Clear Filters**" to reset search and filter options

### Admin Interface Features

- **Event Overview**: See all Amelia events with dates, current restriction status, and access codes
- **Advanced Search**: Real-time search by event name with instant filtering
- **Smart Filters**: Filter by restriction status (restricted/unrestricted) and date (current/past/all)
- **Date Management**: Events are ordered by date with option to hide past events by default
- **Code Visibility**: Access codes are displayed in plaintext for easy reference
- **Individual Management**: Set restrictions per event with unique access codes
- **Bulk Operations**: Efficiently manage multiple event restrictions in a table format
- **Real-time Updates**: All changes saved instantly via AJAX without page reload

### Frontend Behavior

The plugin works with **all Amelia booking interfaces** including shortcodes like `[ameliaevents]`, `[ameliabooking]`, calendar modals, and booking widgets:

#### Event List Views

1. Users browse events normally within Amelia shortcode interfaces
2. When they attempt to book a restricted event by clicking "Continue" or booking buttons
3. The plugin intercepts the booking process and shows an access code modal
4. Upon entering the correct code, the modal closes and booking continues normally
5. Invalid codes show an error message allowing retry

#### Calendar Modal Views

1. Users click on events in Amelia calendar displays
2. Calendar modal opens with event details and booking options
3. For restricted events, clicking "Book Now" triggers the access code modal
4. The plugin uses advanced event detection via title lookup to identify the correct event
5. Access code modal appears **above** the calendar modal (high z-index priority)
6. Verification works seamlessly within the calendar modal context

#### Verification Features

- **Sequential Attempts**: Proper state management allows multiple verification attempts
- **Session Persistence**: Verified access persists for 1 hour in their session
- **Universal Coverage**: Works across all Amelia frontend interfaces
- **State Reset**: Clean verification state management prevents conflicts between events

**Note**: The plugin automatically detects Amelia content loaded via shortcodes, AJAX, and calendar modals, so it works seamlessly with Amelia's dynamic interfaces and Vue.js framework.

## Technical Details

### Security Features

- Access codes are stored in plaintext for admin convenience but verified server-side
- All verification happens server-side via AJAX with secure endpoints
- WordPress nonces protect against CSRF attacks
- Codes are never exposed in client-side JavaScript during verification
- Session-based verification with configurable expiration
- Event detection uses secure title lookup via AJAX for calendar modals

### File Structure

```
lc-amelia-restricted/
├── amelia-restricted-access.php # Main plugin file with all classes (980+ lines)
├── assets/
│   ├── js/
│   │   ├── ara-frontend.js      # Frontend JavaScript for modal and verification (1330+ lines)
│   │   └── ara-debug.js         # Development debugging utilities
│   └── css/
│       └── ara-frontend.css     # Modal and UI styling with high z-index support
└── README.md                    # This documentation
```

### Classes & Architecture

- `AmeliaRestrictedAccess`: Main plugin class with activation/deactivation hooks
- `ARA_Admin`: Comprehensive admin interface with search, filters, and event management
- `ARA_Frontend`: Frontend script enqueuing and modal HTML generation
- `ARA_Ajax`: AJAX handlers for verification, restriction management, and calendar modal support

### Hooks & Filters

- `ara_amelia_post_types`: Filter to modify supported post types

### AJAX Endpoints

#### Frontend Verification

- `ara_verify_access_code`: Verify entered access code
- `ara_check_event_restriction`: Check if event is restricted
- `ara_clear_verification`: Clear verification state
- `ara_find_event_by_title`: Find event ID by title (for calendar modals)
- `ara_list_all_events`: List all events for debugging

#### Admin Management

- `ara_save_event_restriction`: Save event restriction settings
- `ara_get_event_restriction`: Get event restriction status
- `ara_delete_event_restriction`: Remove event restriction

## Browser Support

- Modern browsers with ES5+ support (Chrome, Firefox, Safari, Edge)
- Responsive design optimized for mobile devices and tablets
- Full accessibility features (keyboard navigation, screen readers, ARIA labels)
- High contrast and dark mode support
- Optimized z-index handling to work with Amelia's modal system

## Requirements

- WordPress 5.0+
- Amelia Booking Plugin
- jQuery (included with WordPress)

## Customization

### Styling

Modify `assets/css/ara-frontend.css` to customize the modal appearance. The modal uses a high z-index (`2111111112 !important`) to ensure it appears above Amelia's modals.

### Post Types

Add support for custom post types:

```php
add_filter('ara_amelia_post_types', function($post_types) {
    $post_types[] = 'your_custom_post_type';
    return $post_types;
});
```

### Access Code Requirements

Customize code validation or requirements by modifying the verification logic in the `ARA_Ajax` class.

### Messages

All user-facing text is localized and can be translated using WordPress translation functions.

## Troubleshooting

### Modal Not Appearing

1. **Verify Amelia Content**: Ensure the page contains Amelia shortcodes (`[ameliaevents]`, `[ameliabooking]`, etc.) or calendar widgets
2. **Check Event Restrictions**: Verify the specific event has restricted access enabled in the admin
3. **Event Detection**: Ensure the event is being displayed within the Amelia interface
4. **Browser Console**: Check browser console for JavaScript errors
5. **Z-Index Issues**: If modal appears behind content, verify the z-index is set correctly
6. **Calendar Modal**: For calendar events, ensure the event title matches exactly between calendar and database

### Admin Interface Issues

If you don't see the "Event Restrictions" menu under Amelia:

1. **Check Amelia Installation**: Ensure Amelia plugin is active and events exist in the database
2. **Database Connection**: Verify the plugin can access Amelia's custom database tables
3. **Plugin Activation**: Confirm this plugin is activated in WordPress admin
4. **JavaScript Errors**: Check browser console for any JavaScript errors
5. **Clear Browser Cache**: Try refreshing the page or clearing browser cache
6. **Permissions**: Ensure you have admin privileges to access Amelia settings

### Access Code Not Working

1. **Code Accuracy**: Ensure the code was saved properly in the admin (displayed in plaintext)
2. **Event ID Detection**: Check that the correct event ID is being detected (use browser dev tools)
3. **AJAX Requests**: Verify AJAX requests are reaching the server (check Network tab)
4. **Session State**: Clear browser session/cookies if verification seems stuck
5. **Calendar Events**: For calendar modals, verify the event title lookup is working correctly

### Calendar Modal Issues

For events in Amelia calendar view:

1. **Event Title Matching**: Ensure calendar event titles exactly match the event names in the database
2. **Title Lookup**: The plugin uses AJAX title lookup to find event IDs for calendar modals
3. **Z-Index Conflicts**: Modal should appear above calendar modal (z-index: 2111111112)
4. **Vue.js Integration**: Calendar modals use Vue.js - ensure there are no framework conflicts
5. **Debug Functions**: Use `testARA()` and `listAllEvents()` in browser console for debugging

### Sequential Verification Issues

If repeated verification attempts fail:

1. **State Management**: The plugin should reset button states between attempts
2. **Session Conflicts**: Clear verification state if needed
3. **Button Detection**: Ensure the plugin is detecting the correct booking buttons
4. **Event Switching**: Verify event context is properly updated when switching between events

## Development

### Adding New Button Selectors

Edit the `selectors` array in `assets/js/ara-frontend.js`:

```javascript
var selectors = [
  "[data-amelia-js-continue]",
  ".amelia-btn-book",
  ".el-button--primary",
  ".your-custom-selector", // Add custom selectors here
];
```

### Event ID Detection Methods

The plugin uses multiple fallback methods to detect event IDs:

#### For Event Lists

- Data attributes on buttons/containers (`data-event-id`, `data-amelia-event-id`)
- Hidden form inputs within the Amelia interface
- Amelia JavaScript objects (`window.ameliaBooking.eventId`)
- URL parameters (`ameliaEventId`, `eventId`)
- DOM content analysis within Amelia containers

#### For Calendar Modals

- **Primary Method**: Title-based lookup via AJAX (`ara_find_event_by_title`)
- Modal element data attributes
- Calendar event data attributes
- Script tag content analysis (fallback only)

### Debug Functions

Available in browser console for troubleshooting:

```javascript
// Test the plugin functionality
testARA();

// List all events from database
listAllEvents();

// Get current event context
getEventIdFromContext();

// Force calendar modal detection
forceInterceptCalendarModal();
```

### Calendar Modal Integration

The plugin includes specialized support for Amelia calendar modals:

1. **Title Lookup**: Finds event ID by matching modal title to database event name
2. **High Z-Index**: Modal appears above calendar modal (z-index: 2111111112)
3. **Vue.js Compatible**: Works with Amelia's Vue.js frontend framework
4. **State Management**: Proper verification state handling for modal contexts

This multi-layered approach ensures compatibility with various Amelia configurations and versions.

## License

GPL v2 or later

## Support

For issues related to this plugin, check:

1. WordPress error logs
2. Browser developer console
3. Amelia plugin compatibility
4. Server AJAX response status
