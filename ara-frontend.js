/**
 * Amelia Restricted Access - Frontend JavaScript
 * Handles passcode protection for Amelia events
 */

(function($) {
    'use strict';
    
    // Track verified events to avoid repeated prompts
    var verifiedEvents = new Set();
    
    // Initialize when document is ready
    $(document).ready(function() {
        initializeRestrictions();
        
        // Re-initialize when new content is loaded (for dynamic content)
        var observer = new MutationObserver(function(mutations) {
            var shouldReinit = false;
            mutations.forEach(function(mutation) {
                if (mutation.addedNodes.length > 0) {
                    mutation.addedNodes.forEach(function(node) {
                        if (node.nodeType === 1 && (
                            node.className && (
                                node.className.includes('amelia') ||
                                node.className.includes('am-') ||
                                node.className.includes('booking')
                            )
                        )) {
                            shouldReinit = true;
                        }
                    });
                }
            });
            if (shouldReinit) {
                setTimeout(initializeRestrictions, 100);
            }
        });
        
        observer.observe(document.body, {
            childList: true,
            subtree: true
        });
    });
    
    /**
     * Initialize access restrictions for Amelia events
     */
    function initializeRestrictions() {
        // Find all potential Amelia booking buttons with various selectors
        var selectors = [
            '.amelia-service-book-button',
            '.amelia-event-book-button', 
            '.amelia-booking-button',
            '.am-button-book',
            '.am-event-book',
            '.am-service-book',
            '.wpamelia-book-event',
            '.wpamelia-book-service',
            'button[class*="amelia"][class*="book"]',
            'a[class*="amelia"][class*="book"]',
            '.elementor-button[href*="amelia"]',
            '.wp-block-button__link[href*="amelia"]',
            'button[data-amelia-action="book"]',
            'a[data-amelia-action="book"]',
            '[data-amelia-event-id]',
            '[data-event-id]'
        ];
        
        $(selectors.join(', ')).each(function() {
            var $button = $(this);
            
            // Skip if already processed
            if ($button.data('ara-processed')) {
                return;
            }
            
            $button.data('ara-processed', true);
            
            // Get event ID from various sources
            var eventId = getEventId($button);
            
            if (eventId && !verifiedEvents.has(eventId)) {
                // Check if this event is restricted
                checkEventRestriction(eventId, $button);
            }
        });
    }
    
    /**
     * Extract event ID from button or context
     */
    function getEventId($button) {
        var eventId = null;
        
        // Method 1: Direct data attributes
        eventId = $button.data('amelia-event-id') || 
                 $button.data('event-id') || 
                 $button.data('ameliaEventId') ||
                 $button.attr('data-amelia-event-id') ||
                 $button.attr('data-event-id');
        
        // Method 2: From URL parameters in href
        if (!eventId && $button.attr('href')) {
            var href = $button.attr('href');
            var urlParams = new URLSearchParams(href.split('?')[1] || '');
            eventId = urlParams.get('ameliaEventId') || 
                     urlParams.get('eventId') || 
                     urlParams.get('event_id');
        }
        
        // Method 3: From parent container
        if (!eventId) {
            var $container = $button.closest('[data-amelia-event-id], [data-event-id], .amelia-event, .am-event');
            if ($container.length) {
                eventId = $container.data('amelia-event-id') || 
                         $container.data('event-id') ||
                         $container.attr('data-amelia-event-id') ||
                         $container.attr('data-event-id');
            }
        }
        
        // Method 4: From nearby elements (event cards, etc.)
        if (!eventId) {
            var $eventElement = $button.siblings('[data-amelia-event-id], [data-event-id]').first();
            if (!$eventElement.length) {
                $eventElement = $button.parent().find('[data-amelia-event-id], [data-event-id]').first();
            }
            if ($eventElement.length) {
                eventId = $eventElement.data('amelia-event-id') || 
                         $eventElement.data('event-id') ||
                         $eventElement.attr('data-amelia-event-id') ||
                         $eventElement.attr('data-event-id');
            }
        }
        
        // Method 5: From JavaScript variables or form inputs
        if (!eventId) {
            // Look for hidden inputs near the button
            var $hiddenInput = $button.siblings('input[name*="event"], input[data-name*="event"]').first();
            if (!$hiddenInput.length) {
                $hiddenInput = $button.parent().find('input[name*="event"], input[data-name*="event"]').first();
            }
            if ($hiddenInput.length) {
                eventId = $hiddenInput.val();
            }
        }
        
        // Method 6: Parse from onclick or other attributes
        if (!eventId && $button.attr('onclick')) {
            var onclick = $button.attr('onclick');
            var match = onclick.match(/(?:event_?id|eventId)[:=]\s*['"]?(\d+)['"]?/i);
            if (match) {
                eventId = match[1];
            }
        }
        
        return eventId ? parseInt(eventId) : null;
    }
    
    /**
     * Check if an event requires access code
     */
    function checkEventRestriction(eventId, $button) {
        $.ajax({
            url: araAjax.ajaxurl,
            type: 'POST',
            data: {
                action: 'ara_check_event_restriction',
                event_id: eventId,
                nonce: araAjax.nonce
            },
            success: function(response) {
                if (response.success && response.data.is_restricted) {
                    if (!response.data.is_verified) {
                        // Event is restricted and user hasn't verified yet
                        interceptButton($button, eventId);
                    } else {
                        // User already verified this event
                        verifiedEvents.add(eventId);
                    }
                }
            },
            error: function() {
                console.log('ARA: Error checking event restriction for event ID:', eventId);
            }
        });
    }
    
    /**
     * Intercept button click to show access code modal
     */
    function interceptButton($button, eventId) {
        // Store original click handler
        var originalHandler = $button.data('events') && $button.data('events').click;
        
        // Remove existing click handlers
        $button.off('click.ara');
        
        // Add our intercept handler
        $button.on('click.ara', function(e) {
            e.preventDefault();
            e.stopPropagation();
            showAccessCodeModal(eventId, $button);
            return false;
        });
        
        // Visual indicator (optional)
        $button.addClass('ara-restricted');
    }
    
    /**
     * Show access code modal
     */
    function showAccessCodeModal(eventId, $button) {
        var modalHtml = `
            <div id="ara-access-modal" class="ara-modal-overlay">
                <div class="ara-modal">
                    <div class="ara-modal-header">
                        <h3>${araAjax.strings.accessCodeRequired}</h3>
                        <button class="ara-modal-close">&times;</button>
                    </div>
                    <div class="ara-modal-body">
                        <p>${araAjax.strings.enterAccessCode}</p>
                        <form id="ara-access-form">
                            <div class="ara-form-group">
                                <label for="ara-access-code-input">${araAjax.strings.accessCode}</label>
                                <input type="password" id="ara-access-code-input" placeholder="${araAjax.strings.accessCode}" required>
                            </div>
                            <div class="ara-error-message" id="ara-error-message" style="display: none;"></div>
                            <div class="ara-form-actions">
                                <button type="submit" class="ara-btn ara-btn-primary">${araAjax.strings.verify}</button>
                                <button type="button" class="ara-btn ara-btn-secondary ara-modal-close">${araAjax.strings.cancel}</button>
                            </div>
                        </form>
                    </div>
                </div>
            </div>
        `;
        
        // Remove any existing modal
        $('#ara-access-modal').remove();
        
        // Add modal to page
        $('body').append(modalHtml);
        
        var $modal = $('#ara-access-modal');
        var $form = $('#ara-access-form');
        var $input = $('#ara-access-code-input');
        var $error = $('#ara-error-message');
        var $submitBtn = $form.find('button[type="submit"]');
        
        // Show modal with animation
        setTimeout(function() {
            $modal.addClass('ara-show');
            $input.focus();
        }, 10);
        
        // Handle form submission
        $form.on('submit', function(e) {
            e.preventDefault();
            
            var accessCode = $input.val().trim();
            if (!accessCode) {
                showError($error, 'Please enter an access code');
                return;
            }
            
            // Show loading state
            $submitBtn.prop('disabled', true).text(araAjax.strings.verifying);
            $error.hide();
            
            // Verify access code
            $.ajax({
                url: araAjax.ajaxurl,
                type: 'POST',
                data: {
                    action: 'ara_verify_access_code',
                    event_id: eventId,
                    access_code: accessCode,
                    nonce: araAjax.nonce
                },
                success: function(response) {
                    if (response.success) {
                        // Access granted
                        verifiedEvents.add(eventId);
                        closeModal($modal);
                        
                        // Allow the original button action
                        allowButtonClick($button);
                    } else {
                        showError($error, response.data.message || araAjax.strings.invalidCode);
                    }
                },
                error: function() {
                    showError($error, araAjax.strings.error);
                },
                complete: function() {
                    $submitBtn.prop('disabled', false).text(araAjax.strings.verify);
                }
            });
        });
        
        // Handle modal close
        $modal.on('click', '.ara-modal-close', function() {
            closeModal($modal);
        });
        
        // Close on overlay click
        $modal.on('click', function(e) {
            if (e.target === this) {
                closeModal($modal);
            }
        });
        
        // Close on Escape key
        $(document).on('keydown.ara-modal', function(e) {
            if (e.key === 'Escape') {
                closeModal($modal);
            }
        });
    }
    
    /**
     * Show error message
     */
    function showError($errorElement, message) {
        $errorElement.text(message).show();
        setTimeout(function() {
            $errorElement.hide();
        }, 5000);
    }
    
    /**
     * Close access code modal
     */
    function closeModal($modal) {
        $modal.removeClass('ara-show');
        $(document).off('keydown.ara-modal');
        setTimeout(function() {
            $modal.remove();
        }, 300);
    }
    
    /**
     * Allow button click after verification
     */
    function allowButtonClick($button) {
        // Remove our intercept handler
        $button.off('click.ara');
        $button.removeClass('ara-restricted');
        
        // Trigger the original click
        setTimeout(function() {
            $button.trigger('click');
        }, 100);
    }
    
})(jQuery);