/**
 * Amelia Restricted Access - Admin JavaScript
 * Handles the admin interface for managing event restrictions
 */

(function($) {
    'use strict';
    
    $(document).ready(function() {
        initializeAdminInterface();
    });
    
    /**
     * Initialize the admin interface
     */
    function initializeAdminInterface() {
        // Handle restriction toggle
        $('.restriction-toggle').on('change', function() {
            var $checkbox = $(this);
            var $row = $checkbox.closest('tr');
            var $codeInput = $row.find('.access-code-input');
            
            if ($checkbox.is(':checked')) {
                $codeInput.prop('disabled', false).focus();
            } else {
                $codeInput.prop('disabled', true).val('');
            }
        });
        
        // Handle save restriction
        $('.save-restriction').on('click', function() {
            var $button = $(this);
            var eventId = $button.data('event-id');
            var $row = $button.closest('tr');
            var $checkbox = $row.find('.restriction-toggle');
            var $codeInput = $row.find('.access-code-input');
            var isRestricted = $checkbox.is(':checked');
            var accessCode = $codeInput.val().trim();
            
            if (isRestricted && !accessCode) {
                showMessage('Please enter an access code or disable the restriction.', 'error');
                $codeInput.focus();
                return;
            }
            
            saveEventRestriction(eventId, isRestricted, accessCode, $button, $row);
        });
        
        // Handle remove restriction
        $('.remove-restriction').on('click', function() {
            var $button = $(this);
            var eventId = $button.data('event-id');
            
            if (confirm(araAdmin.strings.confirmDelete)) {
                deleteEventRestriction(eventId, $button);
            }
        });
    }
    
    /**
     * Save event restriction
     */
    function saveEventRestriction(eventId, isRestricted, accessCode, $button, $row) {
        var originalText = $button.text();
        $button.text('Saving...').prop('disabled', true);
        
        $.ajax({
            url: araAdmin.ajaxurl,
            type: 'POST',
            data: {
                action: 'ara_save_event_restriction',
                event_id: eventId,
                is_restricted: isRestricted ? 1 : 0,
                access_code: accessCode,
                nonce: araAdmin.nonce
            },
            success: function(response) {
                if (response.success) {
                    showMessage(araAdmin.strings.saved, 'success');
                    
                    // Update UI
                    var $codeInput = $row.find('.access-code-input');
                    var $removeButton = $row.find('.remove-restriction');
                    
                    if (isRestricted) {
                        $codeInput.attr('placeholder', 'Code is set - enter new to change').val('');
                        
                        if (!$removeButton.length) {
                            $button.after('<button type="button" class="button button-secondary remove-restriction" data-event-id="' + eventId + '">Remove</button>');
                            // Re-bind the click handler for the new button
                            $row.find('.remove-restriction').on('click', function() {
                                if (confirm(araAdmin.strings.confirmDelete)) {
                                    deleteEventRestriction(eventId, $(this));
                                }
                            });
                        }
                    } else {
                        $codeInput.attr('placeholder', 'Enter access code').prop('disabled', true);
                        $removeButton.remove();
                    }
                } else {
                    showMessage(response.data.message || araAdmin.strings.error, 'error');
                }
            },
            error: function() {
                showMessage(araAdmin.strings.error, 'error');
            },
            complete: function() {
                $button.text(originalText).prop('disabled', false);
            }
        });
    }
    
    /**
     * Delete event restriction
     */
    function deleteEventRestriction(eventId, $button) {
        var $row = $button.closest('tr');
        var originalText = $button.text();
        $button.text('Removing...').prop('disabled', true);
        
        $.ajax({
            url: araAdmin.ajaxurl,
            type: 'POST',
            data: {
                action: 'ara_delete_event_restriction',
                event_id: eventId,
                nonce: araAdmin.nonce
            },
            success: function(response) {
                if (response.success) {
                    showMessage('Restriction removed successfully.', 'success');
                    
                    // Update UI
                    var $checkbox = $row.find('.restriction-toggle');
                    var $codeInput = $row.find('.access-code-input');
                    
                    $checkbox.prop('checked', false);
                    $codeInput.attr('placeholder', 'Enter access code').val('').prop('disabled', true);
                    $button.remove();
                } else {
                    showMessage(response.data.message || araAdmin.strings.error, 'error');
                }
            },
            error: function() {
                showMessage(araAdmin.strings.error, 'error');
            },
            complete: function() {
                $button.text(originalText).prop('disabled', false);
            }
        });
    }
    
    /**
     * Show message to user
     */
    function showMessage(message, type) {
        var $messageDiv = $('#ara-message');
        $messageDiv.removeClass('success error')
                   .addClass(type)
                   .text(message)
                   .show();
        
        // Auto-hide success messages
        if (type === 'success') {
            setTimeout(function() {
                $messageDiv.fadeOut();
            }, 3000);
        }
    }
    
})(jQuery);