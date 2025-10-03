/**
 * Amelia Restricted Access - Admin JavaScript
 * Handles the admin interface for managing event restrictions
 */

(function ($) {
  "use strict";

  var currentSort = { column: null, direction: "asc" };

  $(document).ready(function () {
    initializeAdminInterface();
    initializeSearchAndFilter();
    initializeSorting();
    updateResultsCount();
  });

  /**
   * Initialize the admin interface
   */
  function initializeAdminInterface() {
    // Handle restriction toggle
    $(".restriction-toggle").on("change", function () {
      var $checkbox = $(this);
      var $row = $checkbox.closest("tr");
      var $codeInput = $row.find(".access-code-input");

      if ($checkbox.is(":checked")) {
        $codeInput.prop("disabled", false).focus();
        $row.attr("data-event-restricted", "yes");
      } else {
        $codeInput.prop("disabled", true).val("");
        $row.attr("data-event-restricted", "no");
      }

      updateResultsCount();
    });

    // Handle save restriction
    $(".save-restriction").on("click", function () {
      var $button = $(this);
      var eventId = $button.data("event-id");
      var $row = $button.closest("tr");
      var $checkbox = $row.find(".restriction-toggle");
      var $codeInput = $row.find(".access-code-input");
      var isRestricted = $checkbox.is(":checked");
      var accessCode = $codeInput.val().trim();

      if (isRestricted && !accessCode) {
        showMessage(
          "Please enter an access code or disable the restriction.",
          "error"
        );
        $codeInput.focus();
        return;
      }

      saveEventRestriction(eventId, isRestricted, accessCode, $button, $row);
    });

    // Handle remove restriction
    $(".remove-restriction").on("click", function () {
      var $button = $(this);
      var eventId = $button.data("event-id");

      if (confirm(araAdmin.strings.confirmDelete)) {
        deleteEventRestriction(eventId, $button);
      }
    });
  }

  /**
   * Initialize search and filter functionality
   */
  function initializeSearchAndFilter() {
    // Search functionality
    $("#ara-event-search").on("input", function () {
      applyFilters();
    });

    // Status filter
    $("#ara-status-filter").on("change", function () {
      applyFilters();
    });

    // Restriction filter
    $("#ara-restriction-filter").on("change", function () {
      applyFilters();
    });

    // Past events toggle
    $("#ara-show-past-events").on("change", function () {
      applyFilters();
    });

    // Clear filters
    $("#ara-clear-filters").on("click", function () {
      $("#ara-event-search").val("");
      $("#ara-status-filter").val("");
      $("#ara-restriction-filter").val("");
      applyFilters();
    });

    // Apply initial filters (hide past events by default)
    applyFilters();
  }

  /**
   * Initialize table sorting
   */
  function initializeSorting() {
    $(".sortable").on("click", function () {
      var $header = $(this);
      var column = $header.data("sort");

      // Toggle sort direction
      if (currentSort.column === column) {
        currentSort.direction =
          currentSort.direction === "asc" ? "desc" : "asc";
      } else {
        currentSort.column = column;
        currentSort.direction = "asc";
      }

      // Update header classes
      $(".sortable").removeClass("asc desc");
      $header.addClass(currentSort.direction);

      sortTable(column, currentSort.direction);
    });
  }

  /**
   * Apply search and filter criteria
   */
  function applyFilters() {
    var searchTerm = $("#ara-event-search").val().toLowerCase();
    var statusFilter = $("#ara-status-filter").val();
    var restrictionFilter = $("#ara-restriction-filter").val();
    var showPastEvents = $("#ara-show-past-events").is(":checked");

    $("#ara-events-table tbody tr").each(function () {
      var $row = $(this);
      var eventName = $row.data("event-name");
      var eventStatus = $row.data("event-status");
      var eventRestricted = $row.data("event-restricted");
      var eventIsPast = $row.data("event-is-past") === "yes";

      var matchesSearch = !searchTerm || eventName.includes(searchTerm);
      var matchesStatus = !statusFilter || eventStatus === statusFilter;
      var matchesRestriction =
        !restrictionFilter ||
        (restrictionFilter === "restricted" && eventRestricted === "yes") ||
        (restrictionFilter === "unrestricted" && eventRestricted === "no");
      var matchesPastFilter = showPastEvents || !eventIsPast;

      if (
        matchesSearch &&
        matchesStatus &&
        matchesRestriction &&
        matchesPastFilter
      ) {
        $row.removeClass("ara-hidden").show();
      } else {
        $row.addClass("ara-hidden").hide();
      }
    });

    updateResultsCount();
  }

  /**
   * Sort table by column
   */
  function sortTable(column, direction) {
    var $tbody = $("#ara-events-table tbody");
    var $rows = $tbody.find("tr").get();

    $rows.sort(function (a, b) {
      var aVal, bVal;

      if (column === "name") {
        aVal = $(a).data("event-name");
        bVal = $(b).data("event-name");
      } else if (column === "status") {
        aVal = $(a).data("event-status");
        bVal = $(b).data("event-status");
      }

      if (direction === "asc") {
        return aVal.localeCompare(bVal);
      } else {
        return bVal.localeCompare(aVal);
      }
    });

    $.each($rows, function (index, row) {
      $tbody.append(row);
    });
  }

  /**
   * Update the results count display
   */
  function updateResultsCount() {
    var totalRows = $("#ara-events-table tbody tr").length;
    var visibleRows = $("#ara-events-table tbody tr:not(.ara-hidden)").length;
    var restrictedRows = $(
      '#ara-events-table tbody tr:not(.ara-hidden)[data-event-restricted="yes"]'
    ).length;
    var pastRows = $(
      '#ara-events-table tbody tr[data-event-is-past="yes"]'
    ).length;
    var showPastEvents = $("#ara-show-past-events").is(":checked");

    var countText = visibleRows + " of " + totalRows + " events";
    if (restrictedRows > 0) {
      countText += " (" + restrictedRows + " restricted)";
    }
    if (!showPastEvents && pastRows > 0) {
      countText += " · " + pastRows + " past events hidden";
    }

    $("#ara-results-count").text(countText);
  }

  /**
   * Save event restriction
   */
  function saveEventRestriction(
    eventId,
    isRestricted,
    accessCode,
    $button,
    $row
  ) {
    var originalText = $button.text();
    $button.text("Saving...").prop("disabled", true);

    $.ajax({
      url: araAdmin.ajaxurl,
      type: "POST",
      data: {
        action: "ara_save_event_restriction",
        event_id: eventId,
        is_restricted: isRestricted ? 1 : 0,
        access_code: accessCode,
        nonce: araAdmin.nonce,
      },
      success: function (response) {
        if (response.success) {
          showMessage(araAdmin.strings.saved, "success");

          // Update UI
          var $codeInput = $row.find(".access-code-input");
          var $removeButton = $row.find(".remove-restriction");

          if (isRestricted) {
            $codeInput.attr("placeholder", "Enter new code to change");

            if (!$removeButton.length) {
              $button.after(
                '<button type="button" class="button button-secondary remove-restriction" data-event-id="' +
                  eventId +
                  '">Remove</button>'
              );
              // Re-bind the click handler for the new button
              $row.find(".remove-restriction").on("click", function () {
                if (confirm(araAdmin.strings.confirmDelete)) {
                  deleteEventRestriction(eventId, $(this));
                }
              });
            }
          } else {
            $codeInput
              .attr("placeholder", "Enter access code")
              .val("")
              .prop("disabled", true);
            $removeButton.remove();
          }

          updateResultsCount();
        } else {
          showMessage(response.data.message || araAdmin.strings.error, "error");
        }
      },
      error: function () {
        showMessage(araAdmin.strings.error, "error");
      },
      complete: function () {
        $button.text(originalText).prop("disabled", false);
      },
    });
  }

  /**
   * Delete event restriction
   */
  function deleteEventRestriction(eventId, $button) {
    var $row = $button.closest("tr");
    var originalText = $button.text();
    $button.text("Removing...").prop("disabled", true);

    $.ajax({
      url: araAdmin.ajaxurl,
      type: "POST",
      data: {
        action: "ara_delete_event_restriction",
        event_id: eventId,
        nonce: araAdmin.nonce,
      },
      success: function (response) {
        if (response.success) {
          showMessage("Restriction removed successfully.", "success");

          // Update UI
          var $checkbox = $row.find(".restriction-toggle");
          var $codeInput = $row.find(".access-code-input");

          $checkbox.prop("checked", false);
          $codeInput
            .attr("placeholder", "Enter access code")
            .val("")
            .prop("disabled", true);
          $row.attr("data-event-restricted", "no");
          $button.remove();

          updateResultsCount();
        } else {
          showMessage(response.data.message || araAdmin.strings.error, "error");
        }
      },
      error: function () {
        showMessage(araAdmin.strings.error, "error");
      },
      complete: function () {
        $button.text(originalText).prop("disabled", false);
      },
    });
  }

  /**
   * Show message to user
   */
  function showMessage(message, type) {
    var $messageDiv = $("#ara-message");
    $messageDiv
      .removeClass("success error")
      .addClass(type)
      .text(message)
      .show();

    // Auto-hide success messages
    if (type === "success") {
      setTimeout(function () {
        $messageDiv.fadeOut();
      }, 3000);
    }
  }
})(jQuery);
