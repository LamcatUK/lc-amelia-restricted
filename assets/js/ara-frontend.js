/**
 * Amelia Restricted Access - Frontend JavaScript
 */

(function ($) {
  "use strict";

  var ARA = {
    modal: null,
    currentEventId: null,
    currentButton: null,
    currentButtonElement: null,

    init: function () {
      console.log("ARA: Initializing frontend script");
      this.modal = $("#ara-access-modal");
      this.resetAllStates(); // Clean slate on page load
      this.setupModal();
      this.interceptAmeliaButtons();
      this.addDocumentLevelInterceptor();
      this.bindEvents();
    },

    resetAllStates: function () {
      console.log("ARA: Resetting all verification states");
      // Remove any leftover verification states from previous sessions
      $('[id^="am-event-"]').removeAttr(
        "data-ara-verified data-ara-restricted"
      );
      $(".el-button--primary").removeAttr("data-ara-verified");
    },

    addDocumentLevelInterceptor: function () {
      var self = this;

      // Add document-level click interceptor for Amelia events
      document.addEventListener(
        "click",
        function (e) {
          var target = e.target;
          var $target = $(target);

          // Special handling for calendar events - capture event ID when calendar event is clicked
          var $calendarEvent = $target.closest(
            '[data-event-id], .am-calendar-event, .fc-event, .am-event-item, [class*="event"]'
          );
          if ($calendarEvent.length && !target._araBypass) {
            var calendarEventId =
              $calendarEvent.attr("data-event-id") ||
              $calendarEvent.data("event-id") ||
              $calendarEvent.data("eventId") ||
              $calendarEvent.data("id");

            // Also try to extract from class names or other attributes
            if (!calendarEventId) {
              var classNames = $calendarEvent.attr("class") || "";
              var classMatch = classNames.match(/event-(\d+)/);
              if (classMatch) {
                calendarEventId = classMatch[1];
              }
            }

            // Try Vue.js component data
            if (!calendarEventId && $calendarEvent[0].__vue__) {
              var vueComponent = $calendarEvent[0].__vue__;
              if (vueComponent.event && vueComponent.event.id) {
                calendarEventId = vueComponent.event.id;
              } else if (
                vueComponent.$data &&
                vueComponent.$data.event &&
                vueComponent.$data.event.id
              ) {
                calendarEventId = vueComponent.$data.event.id;
              }
            }

            if (calendarEventId) {
              console.log(
                "ARA: Calendar event clicked, storing event ID:",
                calendarEventId
              );
              window.ameliaCalendarCurrentEventId = parseInt(calendarEventId);

              // Also try to store it in a more persistent way
              setTimeout(function () {
                console.log(
                  "ARA: Double-checking stored event ID:",
                  window.ameliaCalendarCurrentEventId
                );
              }, 100);
            } else {
              console.log(
                "ARA: Calendar event clicked but no ID found, element:",
                $calendarEvent[0]
              );
            }
          }

          // Check for bypass flag (but only if verified)
          if (target._araBypass) {
            console.log(
              "ARA: Document interceptor bypassing for verified action"
            );
            return true;
          }

          // Check if this is a click within an Amelia event that might trigger booking
          var $target = $(target);
          var $ameliaEvent = $target.closest('[id^="am-event-"]');

          if ($ameliaEvent.length) {
            // Check if this is a continue/book button
            var isBookingButton =
              $target.is(".el-button--primary") ||
              $target.closest(".el-button--primary").length ||
              $target.is(".am-event-book-continue *") ||
              $target.closest(".am-event-book-continue").length;

            if (isBookingButton) {
              console.log(
                "ARA: Document-level interceptor caught booking button"
              );

              // Try to get event ID
              var id = $ameliaEvent.attr("id");
              var match = id.match(/am-event-(\d+)/);
              if (match) {
                var eventId = parseInt(match[1]);
                console.log(
                  "ARA: Document interceptor found event ID:",
                  eventId
                );

                // Only skip if the event is verified (not just intercepted)
                if (!$ameliaEvent.attr("data-ara-verified")) {
                  console.log("ARA: Event not verified, intercepting");
                  e.preventDefault();
                  e.stopPropagation();
                  e.stopImmediatePropagation();

                  // Store the target for later use
                  self.currentButton = $target.is(".el-button--primary")
                    ? $target
                    : $target.closest(".el-button--primary");
                  self.currentButtonElement = self.currentButton[0];

                  self.checkEventRestriction(eventId, function () {
                    // If not restricted, allow the action by re-triggering
                    self.triggerOriginalAction();
                  });

                  return false;
                } else {
                  console.log("ARA: Event is verified, allowing normal flow");
                }
              }
            }
          }
        },
        true
      ); // Use capture phase
    },

    setupModal: function () {
      // Set modal text from localized strings
      $("#ara-modal-title").text(ara_ajax.messages.title);
      $("#ara-modal-message").text(ara_ajax.messages.message);
      $("#ara-access-code-input").attr(
        "placeholder",
        ara_ajax.messages.placeholder
      );
      $("#ara-submit-btn").text(ara_ajax.messages.submit);
      $("#ara-cancel-btn").text(ara_ajax.messages.cancel);
    },

    bindEvents: function () {
      var self = this;

      // Close modal events
      $(".ara-close, #ara-cancel-btn").on("click", function () {
        self.closeModal();
      });

      // Close modal when clicking outside
      $(window).on("click", function (e) {
        if (e.target === self.modal[0]) {
          self.closeModal();
        }
      });

      // Form submission
      $("#ara-access-form").on("submit", function (e) {
        e.preventDefault();
        self.verifyAccessCode();
      });

      // ESC key to close modal
      $(document).on("keydown", function (e) {
        if (e.keyCode === 27 && self.modal.is(":visible")) {
          self.closeModal();
        }
      });
    },

    interceptAmeliaButtons: function () {
      var self = this;

      // Function to check and intercept buttons
      function checkButtons() {
        // Look for various Amelia continue/book buttons
        var selectors = [
          ".am-event-book-continue .el-button", // New Amelia event list continue button
          ".am-event-modal__header-booking-btn", // Calendar modal book now button
          "[data-amelia-js-continue]",
          ".amelia-btn-book",
          ".am-confirmation-booking",
          ".amelia-booking-continue-button",
          '[data-trigger="continue"]',
          ".amelia-continue-btn",
          ".el-button--primary", // Generic Amelia primary buttons
        ];

        selectors.forEach(function (selector) {
          var $buttons = $(selector);
          if ($buttons.length > 0) {
            console.log(
              "ARA: Found buttons for selector " + selector + ":",
              $buttons.length
            );
          }
          $buttons.each(function () {
            // Re-intercept all buttons, not just non-intercepted ones
            // This ensures buttons remain functional after modal dismissal
            if (!$(this).attr("data-ara-intercepted")) {
              self.addButtonInterceptor($(this));
            }
            // Removed the re-checking message to reduce console spam
          });
        });
      }

      // Initial check
      checkButtons();

      // Use both MutationObserver and periodic checking for better coverage
      var observer = new MutationObserver(function (mutations) {
        var shouldCheck = false;
        mutations.forEach(function (mutation) {
          if (mutation.addedNodes.length > 0) {
            shouldCheck = true;
          }
        });
        if (shouldCheck) {
          setTimeout(checkButtons, 50); // Faster response
        }
      });

      observer.observe(document.body, {
        childList: true,
        subtree: true,
      });

      // Also check periodically in case we miss something and add CSS-based disabling
      setInterval(function () {
        checkButtons();
        self.addCSSDisabling();
      }, 5000); // Reduced from 1000ms to 5000ms
    },

    addCSSDisabling: function () {
      // Add CSS to disable pointer events on unverified restricted events
      if (!document.getElementById("ara-css-disable")) {
        var style = document.createElement("style");
        style.id = "ara-css-disable";
        style.textContent = `
          [id^="am-event-"][data-ara-restricted]:not([data-ara-verified]) .el-button--primary {
            pointer-events: none !important;
            opacity: 0.5 !important;
          }
          [id^="am-event-"][data-ara-restricted]:not([data-ara-verified]) .am-event-book-continue {
            position: relative;
          }
          [id^="am-event-"][data-ara-restricted]:not([data-ara-verified]) .am-event-book-continue::before {
            content: "";
            position: absolute;
            top: 0;
            left: 0;
            right: 0;
            bottom: 0;
            background: transparent;
            z-index: 9999;
            cursor: not-allowed;
          }
        `;
        document.head.appendChild(style);
      }
    },

    addButtonInterceptor: function ($button) {
      var self = this;

      console.log("ARA: Adding interceptor to button:", $button);

      // If already intercepted, clean it up first
      if ($button.attr("data-ara-intercepted")) {
        console.log("ARA: Button already intercepted, cleaning up first");
        $button.off(".ara");
        var buttonElement = $button[0];
        delete buttonElement._araBypass;
      }

      // Mark as intercepted to avoid duplicate handlers
      $button.attr("data-ara-intercepted", "true");

      // Get the DOM element
      var buttonElement = $button[0];

      // Store reference for later use
      buttonElement._araButton = $button;
      buttonElement._araInstance = self;

      // Add native event listener with capture = true to intercept before any other handlers
      buttonElement.addEventListener(
        "click",
        function (e) {
          console.log(
            "ARA: Native click intercepted on button:",
            buttonElement
          );
          console.log("ARA: Button classes:", buttonElement.className);
          console.log("ARA: Button parent:", buttonElement.parentElement);

          // Log if this is a calendar modal button
          if ($button.hasClass("am-event-modal__header-booking-btn")) {
            console.log("ARA: *** CALENDAR MODAL BUTTON CLICKED ***");
            console.log(
              "ARA: Modal container:",
              $button.closest(".am-event-modal")[0]
            );
          }

          // Check for bypass flag (when we're triggering the original action)
          if (buttonElement._araBypass) {
            console.log("ARA: Bypassing interceptor for verified action");
            return true;
          }

          // Check if the event is already verified
          var $ameliaEvent = $button.closest('[id^="am-event-"]');
          if (
            $ameliaEvent.length &&
            $ameliaEvent.attr("data-ara-verified") === "true"
          ) {
            console.log("ARA: Event already verified, allowing normal flow");
            return true;
          }

          console.log("ARA: Native click intercepted");

          // Stop ALL event propagation immediately
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();

          // Try to determine the event ID from various sources
          var eventId = self.getEventIdFromContext($button);
          console.log("ARA: Found event ID:", eventId);

          if (eventId) {
            // If this is a different event than the current one, clear old references
            if (self.currentEventId && self.currentEventId !== eventId) {
              console.log(
                "ARA: Different event clicked, clearing old references"
              );
              self.currentEventId = null;
              self.currentButton = null;
              self.currentButtonElement = null;
            }

            // Store the button for later use
            self.currentButton = $button;
            self.currentButtonElement = buttonElement;

            console.log(
              "ARA: Stored button references - jQuery:",
              self.currentButton,
              "Element:",
              self.currentButtonElement
            );

            self.checkEventRestriction(eventId, function () {
              // If not restricted or already verified, trigger original action by temporarily removing our handler
              self.triggerOriginalAction();
            });
          } else {
            console.log("ARA: No event ID found");

            // Special handling for calendar modals - if we can't find event ID, this might be a calendar modal
            if (
              $button.closest(".am-event-modal, .el-dialog__wrapper").length
            ) {
              console.log("ARA: Calendar modal detected but no event ID found");
              console.log(
                "ARA: Modal HTML:",
                $button
                  .closest(".am-event-modal, .el-dialog__wrapper")[0]
                  .outerHTML.substring(0, 500)
              );

              // For now, allow the action to proceed since we can't determine if it's restricted
              console.log(
                "ARA: Allowing calendar modal action to proceed (no event ID available for restriction check)"
              );
            } else {
              console.log("ARA: No event ID found, allowing normal flow");
            }

            // If we can't determine event ID, allow normal flow by temporarily removing our handler
            self.triggerOriginalAction();
          }

          return false;
        },
        true
      ); // Use capture phase to intercept before Vue/other handlers

      // Also add jQuery handler as backup
      $button.off("click.ara").on("click.ara", function (e) {
        console.log("ARA: jQuery backup interceptor");
        e.preventDefault();
        e.stopImmediatePropagation();
        e.stopPropagation();
        return false;
      });
    },

    getEventIdFromContext: function ($element) {
      var eventId = null;

      // Try various methods to find the event ID

      // 1. Look for am-event-{id} containers (new Amelia structure)
      var $ameliaEvent = $element.closest('[id^="am-event-"]');
      if ($ameliaEvent.length) {
        var id = $ameliaEvent.attr("id");
        var match = id.match(/am-event-(\d+)/);
        if (match) {
          eventId = parseInt(match[1]);
        }
      }

      // 1.5. Look for calendar modal structure (am-event-modal) - PRIORITIZE TITLE LOOKUP
      if (!eventId) {
        var $modalElement = $element.closest(
          ".am-event-modal, .el-dialog__wrapper"
        );
        if ($modalElement.length) {
          console.log("ARA: Found modal element, searching for event ID");

          // FIRST: Try to extract from modal title by matching against known events (most reliable)
          var $modalTitle = $modalElement.find(
            ".am-event-modal__header-title-text"
          );
          if ($modalTitle.length) {
            var modalTitle = $modalTitle.text().trim();
            console.log("ARA: Found modal title:", modalTitle);

            // Make AJAX call to find event by title
            if (modalTitle && typeof ara_ajax !== "undefined") {
              console.log("ARA: Attempting to find event ID by title");

              $.ajax({
                url: ara_ajax.ajax_url,
                method: "POST",
                data: {
                  action: "ara_find_event_by_title",
                  title: modalTitle,
                  nonce: ara_ajax.nonce,
                },
                async: false, // Make synchronous for immediate result
                success: function (response) {
                  console.log("ARA: Title lookup response:", response);
                  if (response.success && response.data.event_id) {
                    eventId = parseInt(response.data.event_id);
                    console.log(
                      "ARA: Found event ID by title lookup:",
                      eventId,
                      "for title:",
                      modalTitle
                    );
                  } else {
                    console.log("ARA: Title lookup failed for:", modalTitle);
                  }
                },
                error: function () {
                  console.log("ARA: Failed to lookup event by title");
                },
              });
            }
          }

          // ONLY if title lookup failed, try other methods
          if (!eventId) {
            // Try to find event ID in modal data attributes or content
            var dataEventId =
              $modalElement.attr("data-event-id") ||
              $modalElement.data("event-id");
            if (dataEventId) {
              eventId = parseInt(dataEventId);
              console.log("ARA: Found event ID in modal data:", eventId);
            } else {
              // Look for event ID in visible calendar elements or store it from calendar click
              if (window.ameliaCalendarCurrentEventId) {
                eventId = window.ameliaCalendarCurrentEventId;
                console.log("ARA: Using stored calendar event ID:", eventId);
              } else {
                console.log("ARA: Searching in modal text for clues");

                // Look for Vue.js component data
                if (window.Vue && $modalElement[0].__vue__) {
                  console.log(
                    "ARA: Found Vue component, checking for event data"
                  );
                  var vueData = $modalElement[0].__vue__;
                  if (
                    vueData.$data &&
                    vueData.$data.event &&
                    vueData.$data.event.id
                  ) {
                    eventId = parseInt(vueData.$data.event.id);
                    console.log("ARA: Found event ID in Vue data:", eventId);
                  }
                }

                // Try to find in global Amelia data
                if (!eventId && window.ameliaBooking) {
                  if (window.ameliaBooking.eventId) {
                    eventId = parseInt(window.ameliaBooking.eventId);
                    console.log(
                      "ARA: Found event ID in ameliaBooking:",
                      eventId
                    );
                  } else if (
                    window.ameliaBooking.data &&
                    window.ameliaBooking.data.eventId
                  ) {
                    eventId = parseInt(window.ameliaBooking.data.eventId);
                    console.log(
                      "ARA: Found event ID in ameliaBooking.data:",
                      eventId
                    );
                  }
                }
              }
            }
          }
        }
      }

      // 2. Look for data attributes on the button or its parents
      if (!eventId) {
        var $container = $element.closest(
          "[data-event-id], [data-amelia-event-id], [data-amelia-booking]"
        );
        if ($container.length) {
          eventId =
            $container.data("event-id") ||
            $container.data("amelia-event-id") ||
            $container.data("amelia-booking");
        }
      }

      // 3. Look for hidden input fields
      if (!eventId) {
        var $eventInput = $element
          .closest(".amelia-booking")
          .find('input[name*="event"], input[data-name*="event"]');
        if ($eventInput.length) {
          eventId = $eventInput.val();
        }
      }

      // 4. Look in the Amelia booking data structure
      if (!eventId && typeof window.ameliaBooking !== "undefined") {
        if (window.ameliaBooking.eventId) {
          eventId = window.ameliaBooking.eventId;
        } else if (
          window.ameliaBooking.appointment &&
          window.ameliaBooking.appointment.eventId
        ) {
          eventId = window.ameliaBooking.appointment.eventId;
        }
      }

      // 4. Look for URL parameters
      if (!eventId) {
        var urlParams = new URLSearchParams(window.location.search);
        eventId = urlParams.get("ameliaEventId") || urlParams.get("eventId");
      }

      // 5. Check for data in the DOM
      if (!eventId) {
        var $ameliaContainer = $element.closest(
          ".amelia-booking-wrapper, .amelia-catalog, .amelia-events"
        );
        if ($ameliaContainer.length) {
          // Try to extract from any script tags or data attributes
          var scriptContent = $ameliaContainer.find("script").text();
          var match = scriptContent.match(/eventId["\']?\s*:\s*["\']?(\d+)/);
          if (match) {
            eventId = match[1];
          }
        }
      }

      return eventId ? parseInt(eventId) : null;
    },

    checkEventRestriction: function (eventId, callback) {
      var self = this;

      $.ajax({
        url: ara_ajax.ajax_url,
        method: "POST",
        data: {
          action: "ara_check_event_restriction",
          event_id: eventId,
          nonce: ara_ajax.nonce,
        },
        success: function (response) {
          console.log("ARA: Check restriction response:", response);
          if (response.success) {
            if (response.data.is_restricted && !response.data.is_verified) {
              console.log("ARA: Event is restricted, showing modal");

              // Mark the event container as restricted
              var $ameliaEvent = self.currentButton
                ? self.currentButton.closest('[id^="am-event-"]')
                : $();
              if ($ameliaEvent.length) {
                $ameliaEvent.attr("data-ara-restricted", "true");
              }

              // Ensure we have a proper button element reference
              if (self.currentButton && self.currentButton.length) {
                self.currentButtonElement = self.currentButton[0];
                console.log(
                  "ARA: Button element set for modal:",
                  self.currentButtonElement
                );
              }

              // Show access code modal
              self.currentEventId = eventId;
              self.showModal();
            } else {
              console.log(
                "ARA: Event not restricted or already verified, proceeding"
              );

              // Mark as verified if it was restricted but now verified
              if (response.data.is_restricted && response.data.is_verified) {
                var $ameliaEvent = self.currentButton
                  ? self.currentButton.closest('[id^="am-event-"]')
                  : $();
                if ($ameliaEvent.length) {
                  $ameliaEvent.attr("data-ara-verified", "true");
                  $ameliaEvent
                    .find(".el-button--primary")
                    .attr("data-ara-verified", "true");
                }
              }

              // Not restricted or already verified, continue
              callback();
            }
          } else {
            console.log(
              "ARA: Error checking restriction, allowing normal flow"
            );
            // Error checking restriction, allow normal flow
            callback();
          }
        },
        error: function () {
          // AJAX error, allow normal flow
          callback();
        },
      });
    },

    triggerOriginalAction: function () {
      var self = this;

      // Enhanced button validation and recovery
      var $button = null;
      var buttonElement = null;

      // Try to use current button reference first
      if (
        self.currentButton &&
        self.currentButton.length &&
        document.contains(self.currentButton[0])
      ) {
        $button = self.currentButton;
        buttonElement = self.currentButtonElement || $button[0];
        console.log("ARA: Using preserved button reference");
      }
      // If current reference is invalid, try to find the button by event ID
      else if (self.currentEventId) {
        console.log(
          "ARA: Button reference invalid, searching by event ID:",
          self.currentEventId
        );

        // First try event list structure
        var $eventContainer = $("#am-event-" + self.currentEventId);
        if ($eventContainer.length) {
          var $foundButton = $eventContainer
            .find(".el-button--primary")
            .first();
          if ($foundButton.length && document.contains($foundButton[0])) {
            $button = $foundButton;
            buttonElement = $foundButton[0];
            // Update our references
            self.currentButton = $button;
            self.currentButtonElement = buttonElement;
            console.log(
              "ARA: Found button by event ID in event list:",
              $button
            );
          }
        }

        // If not found, try calendar modal structure
        if (!$button) {
          var $modalButton = $(
            '.am-event-modal__header-booking-btn[data-ara-intercepted="true"]'
          );
          if ($modalButton.length && document.contains($modalButton[0])) {
            $button = $modalButton;
            buttonElement = $modalButton[0];
            // Update our references
            self.currentButton = $button;
            self.currentButtonElement = buttonElement;
            console.log("ARA: Found button in calendar modal:", $button);
          }
        }
      }

      if ($button && buttonElement) {
        console.log(
          "ARA: Triggering original action - attempting simplified approach"
        );
        console.log("ARA: Button element confirmed:", buttonElement);

        // Mark as verified to bypass our own interceptors
        $button.attr("data-ara-verified", "true");
        buttonElement._araBypass = true;

        // Mark the event container as verified
        var $ameliaEvent = $button.closest('[id^="am-event-"]');
        if ($ameliaEvent.length) {
          $ameliaEvent.attr("data-ara-verified", "true");
          $ameliaEvent.removeAttr("data-ara-restricted");
        }

        setTimeout(function () {
          console.log(
            "ARA: Simplified trigger - removing interceptors temporarily"
          );

          // Store original state
          var wasIntercepted = $button.attr("data-ara-intercepted");

          // Temporarily remove our interceptors
          $button.removeAttr("data-ara-intercepted");
          $button.off(".ara");

          // Try direct click without element replacement
          setTimeout(function () {
            console.log("ARA: Triggering direct click");

            // Multiple click methods
            buttonElement.click();
            $button.trigger("click");

            // Dispatch native event
            var event = new MouseEvent("click", {
              bubbles: true,
              cancelable: true,
              view: window,
            });
            buttonElement.dispatchEvent(event);

            // Clean up bypass flag
            setTimeout(function () {
              delete buttonElement._araBypass;

              // Only re-add interceptor if the button still exists and wasn't replaced by Amelia
              if (document.contains(buttonElement) && wasIntercepted) {
                console.log("ARA: Re-adding interceptor to existing button");
                self.addButtonInterceptor($button);
              }

              // Clear our stored references after successful action
              console.log(
                "ARA: Clearing ALL references after successful action"
              );
              self.currentEventId = null;
              self.currentButton = null;
              self.currentButtonElement = null;
            }, 500);
          }, 10);
        }, 10);
      } else {
        console.error("ARA: No valid button found for triggering action");
        console.log("ARA: Current button:", self.currentButton);
        console.log("ARA: Current event ID:", self.currentEventId);
        console.log(
          "ARA: Available buttons in DOM:",
          $(".el-button--primary").length
        );

        // As a last resort, try to find ANY continue button in the current event
        if (self.currentEventId) {
          var $eventContainer = $("#am-event-" + self.currentEventId);
          console.log("ARA: Event container found:", $eventContainer.length);
          if ($eventContainer.length) {
            var $anyButton = $eventContainer
              .find(".am-event-book-continue .el-button")
              .first();
            console.log(
              "ARA: Any button found in event container:",
              $anyButton.length
            );
            if ($anyButton.length) {
              console.log(
                "ARA: Attempting to click any available button as fallback"
              );
              $anyButton[0].click();
              return;
            }
          }

          // Also try calendar modal as fallback
          var $modalButton = $(".am-event-modal__header-booking-btn").first();
          console.log("ARA: Calendar modal button found:", $modalButton.length);
          if ($modalButton.length) {
            console.log(
              "ARA: Attempting to click calendar modal button as fallback"
            );
            $modalButton[0].click();
          }
        }
      }
    },

    showModal: function () {
      this.modal.show();
      $("#ara-access-code-input").focus();
      this.clearError();
    },

    closeModal: function () {
      var self = this;
      console.log("ARA: Modal closed without verification");
      console.log("ARA: Current button:", this.currentButton);
      console.log("ARA: Current event ID:", this.currentEventId);

      this.modal.hide();
      $("#ara-access-code-input").val("");
      this.clearError();

      // CRITICAL: Clear server-side verification when modal is dismissed
      if (this.currentEventId) {
        console.log(
          "ARA: Clearing server-side verification for event",
          this.currentEventId
        );

        // Store the event ID for potential retry
        var dismissedEventId = this.currentEventId;

        $.ajax({
          url: ara_ajax.ajax_url,
          method: "POST",
          data: {
            action: "ara_clear_verification",
            event_id: dismissedEventId,
            nonce: ara_ajax.nonce,
          },
          success: function (response) {
            console.log("ARA: Server verification cleared:", response);
          },
          error: function () {
            console.log(
              "ARA: Failed to clear server verification (continuing anyway)"
            );
          },
        });
      }

      // Reset client-side state for sequential attempts
      if (this.currentButton && this.currentEventId) {
        var $ameliaEvent = this.currentButton.closest('[id^="am-event-"]');
        var buttonElement = this.currentButtonElement || this.currentButton[0];

        console.log("ARA: Found event container:", $ameliaEvent.length);
        console.log("ARA: Button element:", buttonElement);
        console.log(
          "ARA: Button still in DOM:",
          document.contains(buttonElement)
        );

        // Reset ALL verification states
        if ($ameliaEvent.length) {
          $ameliaEvent.removeAttr("data-ara-verified");
          $ameliaEvent.attr("data-ara-restricted", "true"); // Keep as restricted
          $ameliaEvent
            .find(".el-button--primary")
            .removeAttr("data-ara-verified");
          console.log(
            "ARA: Event container state reset - restricted:",
            $ameliaEvent.attr("data-ara-restricted")
          );
        }

        // Reset button states
        this.currentButton.removeAttr("data-ara-verified");
        delete buttonElement._araBypass;

        console.log("ARA: Button state reset - verified attr removed");

        // Force re-interceptor setup
        var currentButton = this.currentButton;
        var currentEventId = this.currentEventId;

        setTimeout(function () {
          console.log("ARA: Setting up fresh interceptor for next attempt");

          // Remove any residual interceptor state
          currentButton.removeAttr("data-ara-intercepted");
          currentButton.off(".ara");
          var elem = currentButton[0];
          delete elem._araBypass;
          delete elem._araButton;
          delete elem._araInstance;

          // Re-add clean interceptor
          self.addButtonInterceptor(currentButton);

          console.log("ARA: Fresh interceptor ready for event", currentEventId);
        }, 150);
      }

      // Clear our references ONLY if user actually cancelled (don't clear if verification succeeded)
      // NOTE: Keep currentEventId, currentButton and currentButtonElement for potential retry
      // They will be cleared when verification succeeds or when a new button is clicked
      console.log("ARA: Modal dismissed - preserving references for retry");
      console.log(
        "ARA: Preserved - Event ID:",
        this.currentEventId,
        "Button:",
        this.currentButton
      );
    },

    refreshButtonInterceptor: function ($button) {
      if (!$button || !$button.length) {
        console.log("ARA: Cannot refresh - no button provided");
        return;
      }

      console.log(
        "ARA: Refreshing button interceptor after modal dismissal for:",
        $button
      );

      var buttonElement = $button[0];

      // Remove any existing interceptor state
      console.log("ARA: Removing existing interceptor state");
      $button.removeAttr("data-ara-intercepted");
      $button.off(".ara");
      delete buttonElement._araBypass;

      // Re-add the interceptor fresh
      console.log("ARA: Re-adding fresh interceptor");
      this.addButtonInterceptor($button);

      console.log(
        "ARA: Button refresh complete - intercepted:",
        $button.attr("data-ara-intercepted")
      );
    },

    verifyAccessCode: function () {
      var self = this;
      var accessCode = $("#ara-access-code-input").val().trim();

      console.log("ARA: Starting verification");
      console.log("ARA: - Event ID:", this.currentEventId);
      console.log("ARA: - Current Button:", this.currentButton);
      console.log("ARA: - Current Button Element:", this.currentButtonElement);
      console.log(
        "ARA: - Button exists in DOM:",
        this.currentButton ? document.contains(this.currentButton[0]) : "N/A"
      );

      if (!accessCode) {
        this.showError(ara_ajax.messages.invalid);
        return;
      }

      // Additional safety check - try to find the button if we lost the reference
      if (
        !this.currentButton ||
        !this.currentButton.length ||
        !document.contains(this.currentButton[0])
      ) {
        console.log("ARA: Button reference lost, attempting to find it again");

        // Try to find the button for the current event
        if (this.currentEventId) {
          var $eventContainer = $("#am-event-" + this.currentEventId);
          if ($eventContainer.length) {
            var $foundButton = $eventContainer.find(
              '.el-button--primary[data-ara-intercepted="true"]'
            );
            if ($foundButton.length) {
              console.log("ARA: Found button again:", $foundButton);
              this.currentButton = $foundButton;
              this.currentButtonElement = $foundButton[0];
            } else {
              console.log(
                "ARA: Could not find intercepted button in event container"
              );
            }
          }
        }
      }

      // Disable submit button during verification
      $("#ara-submit-btn").prop("disabled", true).text("Verifying...");

      $.ajax({
        url: ara_ajax.ajax_url,
        method: "POST",
        data: {
          action: "ara_verify_access_code",
          event_id: this.currentEventId,
          access_code: accessCode,
          nonce: ara_ajax.nonce,
        },
        success: function (response) {
          $("#ara-submit-btn")
            .prop("disabled", false)
            .text(ara_ajax.messages.submit);

          if (response.success) {
            // Close modal and continue with booking
            self.modal.hide();
            $("#ara-access-code-input").val("");
            self.clearError();

            console.log("ARA: Access code verified, proceeding with booking");
            console.log(
              "ARA: Pre-verification - Event ID:",
              self.currentEventId,
              "Button:",
              self.currentButton
            );

            // If we don't have a valid button reference, try to find it
            if (
              !self.currentButton ||
              !self.currentButton.length ||
              !document.contains(self.currentButton[0])
            ) {
              console.log(
                "ARA: Button reference invalid, searching for button in event",
                self.currentEventId
              );

              if (self.currentEventId) {
                var $eventContainer = $("#am-event-" + self.currentEventId);
                if ($eventContainer.length) {
                  var $button = $eventContainer
                    .find(".el-button--primary")
                    .first();
                  if ($button.length) {
                    console.log("ARA: Found replacement button:", $button);
                    self.currentButton = $button;
                    self.currentButtonElement = $button[0];
                  }
                }
              }
            }

            // Mark the event and button as verified
            var $ameliaEvent = self.currentButton
              ? self.currentButton.closest('[id^="am-event-"]')
              : $();
            if ($ameliaEvent.length) {
              $ameliaEvent.attr("data-ara-verified", "true");
              $ameliaEvent.removeAttr("data-ara-restricted");
              $ameliaEvent
                .find(".el-button--primary")
                .attr("data-ara-verified", "true");
            }

            // Trigger the original action
            self.triggerOriginalAction();
          } else {
            // Show error message
            self.showError(response.data.message || ara_ajax.messages.invalid);
            $("#ara-access-code-input").focus().select();
          }
        },
        error: function () {
          $("#ara-submit-btn")
            .prop("disabled", false)
            .text(ara_ajax.messages.submit);
          self.showError(ara_ajax.messages.error);
        },
      });
    },

    showError: function (message) {
      $("#ara-error-message").text(message).show();
    },

    clearError: function () {
      $("#ara-error-message").hide();
    },

    // Debug helper function
    debugCalendarModal: function () {
      console.log("=== ARA DEBUG: Calendar Modal Debug ===");

      var modalButton = document.querySelector(
        ".am-event-modal__header-booking-btn"
      );
      if (modalButton) {
        console.log("Calendar modal button found:");
        console.log(
          "  - data-ara-intercepted:",
          modalButton.getAttribute("data-ara-intercepted")
        );
        console.log(
          "  - data-ara-verified:",
          modalButton.getAttribute("data-ara-verified")
        );
        console.log("  - _araBypass:", modalButton._araBypass);
        console.log("  - Classes:", modalButton.className);
        console.log(
          "  - Event listeners:",
          modalButton._araButton ? "ARA attached" : "No ARA"
        );

        // Test our event ID detection
        var $button = $(modalButton);
        var detectedId = this.getEventIdFromContext($button);
        console.log("  - Detected event ID:", detectedId);

        // Check if interceptor is properly attached
        var hasNativeListener = modalButton._araInstance ? true : false;
        console.log("  - Native listener attached:", hasNativeListener);

        // Get modal title for debugging
        var modalTitle = document.querySelector(
          ".am-event-modal__header-title-text"
        );
        var titleText = modalTitle
          ? modalTitle.textContent.trim()
          : "Not found";
        console.log("  - Modal title:", titleText);

        // Test title lookup manually
        if (modalTitle && titleText && typeof ara_ajax !== "undefined") {
          console.log("  - Testing title lookup for:", titleText);
          $.ajax({
            url: ara_ajax.ajax_url,
            method: "POST",
            data: {
              action: "ara_find_event_by_title",
              title: titleText,
              nonce: ara_ajax.nonce,
            },
            async: false,
            success: function (response) {
              console.log("  - Title lookup result:", response);
            },
            error: function (xhr, status, error) {
              console.log("  - Title lookup error:", error);
            },
          });
        }

        return {
          button: modalButton,
          intercepted: modalButton.getAttribute("data-ara-intercepted"),
          eventId: detectedId,
          hasListener: hasNativeListener,
          title: titleText,
        };
      } else {
        console.log("No calendar modal button found");
        return null;
      }
    },

    // Force re-intercept calendar modal buttons
    forceInterceptCalendarModal: function () {
      console.log("ARA: Force intercepting calendar modal buttons");

      var modalButtons = document.querySelectorAll(
        ".am-event-modal__header-booking-btn"
      );
      var self = this;

      modalButtons.forEach(function (button) {
        var $button = $(button);

        // Remove existing interceptor if any
        if (button.getAttribute("data-ara-intercepted")) {
          console.log(
            "ARA: Removing existing interceptor from calendar button"
          );
          $button.off(".ara");
          $button.removeAttr("data-ara-intercepted");
          delete button._araBypass;
          delete button._araButton;
          delete button._araInstance;
        }

        // Add fresh interceptor
        console.log("ARA: Adding fresh interceptor to calendar button");
        self.addButtonInterceptor($button);
      });

      return modalButtons.length;
    },
  };

  // Expose ARA globally immediately
  window.ARA = ARA;

  // Simple debug function available immediately
  window.testARA = function () {
    console.log("=== ARA Test Function ===");
    console.log("ARA object available:", typeof window.ARA);

    if (window.ARA) {
      console.log("1. Checking current state:");
      var result = window.ARA.debugCalendarModal();
      console.log("Debug result:", result);

      console.log("2. Force re-intercepting calendar buttons:");
      var intercepted = window.ARA.forceInterceptCalendarModal();
      console.log("Intercepted", intercepted, "calendar buttons");

      console.log("3. Re-checking state after intercept:");
      var newResult = window.ARA.debugCalendarModal();
      console.log("New debug result:", newResult);

      return {
        before: result,
        interceptedCount: intercepted,
        after: newResult,
      };
    } else {
      console.log("ARA object not available");
      return null;
    }
  };

  // Debug function to list all events
  window.listAllEvents = function () {
    console.log("=== ARA: Listing All Events ===");

    if (typeof ara_ajax !== "undefined") {
      $.ajax({
        url: ara_ajax.ajax_url,
        method: "POST",
        data: {
          action: "ara_list_all_events",
          nonce: ara_ajax.nonce,
        },
        success: function (response) {
          console.log("All events in database:", response);
          if (response.success && response.data.events) {
            response.data.events.forEach(function (event) {
              console.log("Event ID:", event.id, "Name:", event.name);
            });
          }
        },
        error: function (xhr, status, error) {
          console.log("Error listing events:", error);
        },
      });
    } else {
      console.log("ara_ajax not available");
    }
  };

  // Initialize when document is ready
  $(document).ready(function () {
    ARA.init();

    // Expose ARA globally for debugging
    window.ARA = ARA;
    console.log("ARA: Object exposed globally for debugging");
  });

  // Also initialize after Amelia components load
  $(window).on("load", function () {
    setTimeout(function () {
      ARA.interceptAmeliaButtons();

      // Ensure ARA is still globally available
      if (!window.ARA) {
        window.ARA = ARA;
        console.log("ARA: Re-exposed object globally after load");
      }
    }, 1000);
  });
})(jQuery);
