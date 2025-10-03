/**
 * Amelia Restricted Access - Frontend JavaScript
 */

(function($) {
    'use strict';
    
    var ARA = {
        modal: null,
        currentEventId: null,
        originalContinueHandler: null,
        
        init: function() {
            this.modal = $('#ara-access-modal');
            this.setupModal();
            this.interceptAmeliaButtons();
            this.bindEvents();
        },
        
        setupModal: function() {
            // Set modal text from localized strings
            $('#ara-modal-title').text(ara_ajax.messages.title);
            $('#ara-modal-message').text(ara_ajax.messages.message);
            $('#ara-access-code-input').attr('placeholder', ara_ajax.messages.placeholder);
            $('#ara-submit-btn').text(ara_ajax.messages.submit);
            $('#ara-cancel-btn').text(ara_ajax.messages.cancel);
        },
        
        bindEvents: function() {
            var self = this;
            
            // Close modal events
            $('.ara-close, #ara-cancel-btn').on('click', function() {
                self.closeModal();
            });
            
            // Close modal when clicking outside
            $(window).on('click', function(e) {
                if (e.target === self.modal[0]) {
                    self.closeModal();
                }
            });
            
            // Form submission
            $('#ara-access-form').on('submit', function(e) {
                e.preventDefault();
                self.verifyAccessCode();
            });
            
            // ESC key to close modal
            $(document).on('keydown', function(e) {
                if (e.keyCode === 27 && self.modal.is(':visible')) {
                    self.closeModal();
                }
            });
        },
        
        interceptAmeliaButtons: function() {
            var self = this;
            
            // Function to check and intercept buttons
            function checkButtons() {
                // Look for various Amelia continue/book buttons
                var selectors = [
                    '[data-amelia-js-continue]',
                    '.amelia-btn-book',
                    '.am-confirmation-booking',
                    '.amelia-booking-continue-button',
                    '[data-trigger="continue"]',
                    '.amelia-continue-btn'
                ];
                
                selectors.forEach(function(selector) {
                    $(selector).not('[data-ara-intercepted]').each(function() {
                        self.addButtonInterceptor($(this));
                    });
                });
            }
            
            // Initial check
            checkButtons();
            
            // Watch for dynamically added buttons (Amelia loads content via AJAX)
            var observer = new MutationObserver(function(mutations) {
                var shouldCheck = false;
                mutations.forEach(function(mutation) {
                    if (mutation.addedNodes.length > 0) {
                        shouldCheck = true;
                    }
                });
                if (shouldCheck) {
                    setTimeout(checkButtons, 100);
                }
            });
            
            observer.observe(document.body, {
                childList: true,
                subtree: true
            });
        },
        
        addButtonInterceptor: function($button) {
            var self = this;
            
            // Mark as intercepted to avoid duplicate handlers
            $button.attr('data-ara-intercepted', 'true');
            
            // Store original click handler
            var originalEvents = $._data($button[0], 'events');
            
            // Remove existing click handlers and store them
            $button.off('click.amelia');
            
            // Add our interceptor
            $button.on('click.ara', function(e) {
                e.preventDefault();
                e.stopPropagation();
                
                // Try to determine the event ID from various sources
                var eventId = self.getEventIdFromContext($(this));
                
                if (eventId) {
                    self.checkEventRestriction(eventId, function() {
                        // If not restricted or already verified, trigger original action
                        self.triggerOriginalAction($button);
                    });
                } else {
                    // If we can't determine event ID, allow normal flow
                    self.triggerOriginalAction($button);
                }
            });
        },
        
        getEventIdFromContext: function($element) {
            var eventId = null;
            
            // Try various methods to find the event ID
            
            // 1. Look for data attributes on the button or its parents
            var $container = $element.closest('[data-event-id], [data-amelia-event-id], [data-amelia-booking]');
            if ($container.length) {
                eventId = $container.data('event-id') || $container.data('amelia-event-id') || $container.data('amelia-booking');
            }
            
            // 2. Look for hidden input fields
            if (!eventId) {
                var $eventInput = $element.closest('.amelia-booking').find('input[name*="event"], input[data-name*="event"]');
                if ($eventInput.length) {
                    eventId = $eventInput.val();
                }
            }
            
            // 3. Look in the Amelia booking data structure
            if (!eventId && typeof window.ameliaBooking !== 'undefined') {
                if (window.ameliaBooking.eventId) {
                    eventId = window.ameliaBooking.eventId;
                } else if (window.ameliaBooking.appointment && window.ameliaBooking.appointment.eventId) {
                    eventId = window.ameliaBooking.appointment.eventId;
                }
            }
            
            // 4. Look for URL parameters
            if (!eventId) {
                var urlParams = new URLSearchParams(window.location.search);
                eventId = urlParams.get('ameliaEventId') || urlParams.get('eventId');
            }
            
            // 5. Check for data in the DOM
            if (!eventId) {
                var $ameliaContainer = $element.closest('.amelia-booking-wrapper, .amelia-catalog, .amelia-events');
                if ($ameliaContainer.length) {
                    // Try to extract from any script tags or data attributes
                    var scriptContent = $ameliaContainer.find('script').text();
                    var match = scriptContent.match(/eventId["\']?\s*:\s*["\']?(\d+)/);
                    if (match) {
                        eventId = match[1];
                    }
                }
            }
            
            return eventId ? parseInt(eventId) : null;
        },
        
        checkEventRestriction: function(eventId, callback) {
            var self = this;
            
            $.ajax({
                url: ara_ajax.ajax_url,
                method: 'POST',
                data: {
                    action: 'ara_get_event_restriction',
                    event_id: eventId,
                    nonce: ara_ajax.nonce
                },
                success: function(response) {
                    if (response.success) {
                        if (response.data.is_restricted && !response.data.is_verified) {
                            // Show access code modal
                            self.currentEventId = eventId;
                            self.showModal();
                        } else {
                            // Not restricted or already verified, continue
                            callback();
                        }
                    } else {
                        // Error checking restriction, allow normal flow
                        callback();
                    }
                },
                error: function() {
                    // AJAX error, allow normal flow
                    callback();
                }
            });
        },
        
        triggerOriginalAction: function($button) {
            // Restore original Amelia functionality
            $button.off('click.ara');
            
            // Trigger the original click
            setTimeout(function() {
                $button.trigger('click');
            }, 10);
        },
        
        showModal: function() {
            this.modal.show();
            $('#ara-access-code-input').focus();
            this.clearError();
        },
        
        closeModal: function() {
            this.modal.hide();
            $('#ara-access-code-input').val('');
            this.clearError();
            this.currentEventId = null;
        },
        
        verifyAccessCode: function() {
            var self = this;
            var accessCode = $('#ara-access-code-input').val().trim();
            
            if (!accessCode) {
                this.showError(ara_ajax.messages.invalid);
                return;
            }
            
            // Disable submit button during verification
            $('#ara-submit-btn').prop('disabled', true).text('Verifying...');
            
            $.ajax({
                url: ara_ajax.ajax_url,
                method: 'POST',
                data: {
                    action: 'ara_verify_code',
                    event_id: this.currentEventId,
                    access_code: accessCode,
                    nonce: ara_ajax.nonce
                },
                success: function(response) {
                    $('#ara-submit-btn').prop('disabled', false).text(ara_ajax.messages.submit);
                    
                    if (response.success) {
                        // Close modal and continue with booking
                        self.closeModal();
                        
                        // Find the original button and trigger its action
                        var $button = $('[data-ara-intercepted="true"]').last();
                        if ($button.length) {
                            self.triggerOriginalAction($button);
                        }
                    } else {
                        // Show error message
                        self.showError(response.data.message || ara_ajax.messages.invalid);
                        $('#ara-access-code-input').focus().select();
                    }
                },
                error: function() {
                    $('#ara-submit-btn').prop('disabled', false).text(ara_ajax.messages.submit);
                    self.showError(ara_ajax.messages.error);
                }
            });
        },
        
        showError: function(message) {
            $('#ara-error-message').text(message).show();
        },
        
        clearError: function() {
            $('#ara-error-message').hide();
        }
    };
    
    // Initialize when document is ready
    $(document).ready(function() {
        ARA.init();
    });
    
    // Also initialize after Amelia components load
    $(window).on('load', function() {
        setTimeout(function() {
            ARA.interceptAmeliaButtons();
        }, 1000);
    });
    
})(jQuery);