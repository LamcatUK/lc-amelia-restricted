/**
 * ARA Debug Helper - Add to console to debug sequential verification
 */

window.ARA_DEBUG = {
  // Check button states
  checkButtonStates: function () {
    console.log("=== ARA DEBUG: Button States ===");

    var buttons = document.querySelectorAll(".el-button--primary");
    buttons.forEach(function (btn, index) {
      console.log("Button " + index + ":");
      console.log(
        "  - data-ara-intercepted:",
        btn.getAttribute("data-ara-intercepted")
      );
      console.log(
        "  - data-ara-verified:",
        btn.getAttribute("data-ara-verified")
      );
      console.log("  - _araBypass:", btn._araBypass);
      console.log("  - Element:", btn);
    });
  },

  // Check event container states
  checkEventStates: function () {
    console.log("=== ARA DEBUG: Event Container States ===");

    var events = document.querySelectorAll('[id^="am-event-"]');
    events.forEach(function (event, index) {
      console.log("Event " + index + " (" + event.id + "):");
      console.log(
        "  - data-ara-restricted:",
        event.getAttribute("data-ara-restricted")
      );
      console.log(
        "  - data-ara-verified:",
        event.getAttribute("data-ara-verified")
      );
      console.log("  - Element:", event);
    });
  },

  // Check session storage
  checkSessionStorage: function () {
    console.log("=== ARA DEBUG: Session Storage ===");

    for (var i = 0; i < sessionStorage.length; i++) {
      var key = sessionStorage.key(i);
      if (key.startsWith("ara_verified_")) {
        console.log(key + ":", sessionStorage.getItem(key));
      }
    }
  },

  // Full debug check
  fullCheck: function () {
    this.checkButtonStates();
    this.checkEventStates();
    this.checkSessionStorage();
  },

  // Reset everything for testing
  resetAll: function () {
    console.log("=== ARA DEBUG: Resetting All States ===");

    // Clear all button states
    var buttons = document.querySelectorAll(".el-button--primary");
    buttons.forEach(function (btn) {
      btn.removeAttribute("data-ara-intercepted");
      btn.removeAttribute("data-ara-verified");
      delete btn._araBypass;
    });

    // Clear all event states
    var events = document.querySelectorAll('[id^="am-event-"]');
    events.forEach(function (event) {
      event.removeAttribute("data-ara-restricted");
      event.removeAttribute("data-ara-verified");
    });

    // Clear session storage
    for (var i = sessionStorage.length - 1; i >= 0; i--) {
      var key = sessionStorage.key(i);
      if (key.startsWith("ara_verified_")) {
        sessionStorage.removeItem(key);
      }
    }

    console.log("All states reset");
  },

  // Simulate button click to test interception
  testButtonClick: function (buttonIndex) {
    buttonIndex = buttonIndex || 0;
    var buttons = document.querySelectorAll(".el-button--primary");
    if (buttons[buttonIndex]) {
      console.log("=== ARA DEBUG: Testing button click ===");
      buttons[buttonIndex].click();
    } else {
      console.log("Button not found at index", buttonIndex);
    }
  },

  // Check calendar modal state
  checkCalendarModal: function () {
    console.log("=== ARA DEBUG: Calendar Modal State ===");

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
      console.log("  - Element:", modalButton);
      console.log("  - Classes:", modalButton.className);
      console.log("  - Parent:", modalButton.parentElement);
    } else {
      console.log("No calendar modal button found");
    }

    console.log(
      "Current stored event ID:",
      window.ameliaCalendarCurrentEventId
    );

    var modal = document.querySelector(".am-event-modal, .el-dialog__wrapper");
    if (modal) {
      console.log("Modal container found:", modal);
      console.log("  - data-event-id:", modal.getAttribute("data-event-id"));
      console.log("  - Vue component:", modal.__vue__);
    } else {
      console.log("No modal container found");
    }

    // Try to find event ID using our own function
    if (
      modalButton &&
      window.ARA &&
      typeof window.ARA.getEventIdFromContext === "function"
    ) {
      console.log("Testing our event ID detection:");
      var detectedId = window.ARA.getEventIdFromContext($(modalButton));
      console.log("  - Detected event ID:", detectedId);
    }
  },

  // Test calendar modal button click
  testCalendarButton: function () {
    console.log("=== ARA DEBUG: Testing Calendar Button ===");
    var modalButton = document.querySelector(
      ".am-event-modal__header-booking-btn"
    );
    if (modalButton) {
      console.log("Clicking calendar modal button...");
      modalButton.click();
    } else {
      console.log("No calendar modal button found to test");
    }
  },
};

console.log(
  "ARA Debug helper loaded. Use ARA_DEBUG.fullCheck() to check states."
);
console.log("Available methods:");
console.log("  - ARA_DEBUG.checkButtonStates()");
console.log("  - ARA_DEBUG.checkEventStates()");
console.log("  - ARA_DEBUG.checkSessionStorage()");
console.log("  - ARA_DEBUG.fullCheck()");
console.log("  - ARA_DEBUG.resetAll()");
console.log("  - ARA_DEBUG.testButtonClick(index)");
console.log("  - ARA_DEBUG.checkCalendarModal()");
console.log("  - ARA_DEBUG.testCalendarButton()");
