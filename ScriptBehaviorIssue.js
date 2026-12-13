let behaviorIssue_data = [];
let behaviorIssue_selectedOwner = "";
let behaviorIssue_ownerUpdateTaskId = "";
let behaviorIssue_ownerSearchInitialized = false;
let behaviorIssue_updateRequest = null;
let behaviorIssue_incidentTaskId = "";
const BEHAVIOR_ISSUE_UPDATE_API = "Update_Behaviorua_issue";

function showBehaviorIssueListPopup() {
  return behaviorIssue_load();
}

async function behaviorIssue_load() {
  const response = await CALL_API_READ("GET_ISSUE_TRACKERSHEET_DATA", {
    sheetName: "Pending Actions",
  });
  const allTasks = CONVERT_ROWS_TO_OBJECTS(response?.data);

  behaviorIssue_data = allTasks
    .filter((task) =>
      String(task.ticketFor || "").toLowerCase().includes("behavioural issues"),
    )
    .map((task) => {
      const status = task.status || "Pending";
      const selectedName = behaviorIssue_normalizeName(selectedDevoteeName);

      return {
        ...task,
        status,
        canReview:
          (["Pending", "In Progress"].includes(status) &&
            behaviorIssue_normalizeName(task.actionOwnerName) === selectedName) ||
          (["In Review", "Due Date Ext Req"].includes(status) &&
            behaviorIssue_normalizeName(task.reviewerName) === selectedName),
      };
    });

  behaviorIssue_bindFilters();
  behaviorIssue_applyFilters();
  document.getElementById("behavIssue_title").textContent =
    "Behavior Issue List";
}

function behaviorIssue_normalizeName(name) {
  return String(name || "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

function behaviorIssue_bindFilters() {
  const statusFilter = document.getElementById("behaviorIssue_statusFilter");
  const ownerFilter = document.getElementById("behaviorIssue_ownerFilter");

  const statuses = [...new Set(behaviorIssue_data.map((task) => task.status))].sort();
  let owners = [
    ...new Set(
      behaviorIssue_data.flatMap((task) => [
        task.actionOwnerName,
        task.reviewerName,
      ]),
    ),
  ]
    .filter(Boolean)
    .sort();

  statusFilter.innerHTML = '<option value="All">All</option>';
  ownerFilter.innerHTML = '<option value="All">All</option>';

  statuses.forEach((status) => {
    statusFilter.innerHTML += `<option value="${status}">${status}</option>`;
  });
  owners.forEach((owner) => {
    ownerFilter.innerHTML += `<option value="${owner}">${owner}</option>`;
  });

}

function behaviorIssue_applyFilters() {
  const status = document.getElementById("behaviorIssue_statusFilter").value;
  const owner = document.getElementById("behaviorIssue_ownerFilter").value;
  const dueDate = document.getElementById("behaviorIssue_dueDateFilter").value;
  const search = document
    .getElementById("behaviorIssue_search")
    .value.trim()
    .toLowerCase();
  const normalizedOwner = behaviorIssue_normalizeName(owner);

  const filtered = behaviorIssue_data.filter((task) => {
    if (status !== "All" && task.status !== status) return false;
    if (!behaviorIssue_matchesDueDate(task.dueDate, dueDate)) return false;

    if (owner !== "All") {
      const isReviewStatus = ["In Review", "Due Date Ext Req"].includes(
        task.status,
      );
      const actionOwner = behaviorIssue_normalizeName(task.actionOwnerName);
      const reviewer = behaviorIssue_normalizeName(task.reviewerName);

      if (isReviewStatus ? actionOwner !== normalizedOwner && reviewer !== normalizedOwner : actionOwner !== normalizedOwner) {
        return false;
      }
    }

    if (search) {
      const searchableText = [
        task.actionDescription,
        task.ticketFor,
        task.actionOwnerName,
        task.reviewerName,
        task.status,
        task.createdBy,
        task.taskId,
        task.remarks,
      ]
        .join(" ")
        .toLowerCase();
      if (!searchableText.includes(search)) return false;
    }

    return true;
  });

  behaviorIssue_render(filtered);
}

function behaviorIssue_matchesDueDate(dueDate, filter) {
  if (filter === "All") return true;
  if (!dueDate) return filter === "NoDueDate";

  const parts = String(dueDate).trim().split("/");
  if (parts.length !== 3) return false;

  const due = new Date(Number(parts[2]), Number(parts[1]) - 1, Number(parts[0]));
  due.setHours(0, 0, 0, 0);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const diffDays = Math.round((due.getTime() - today.getTime()) / 86400000);

  switch (filter) {
    case "Overdue":
      return diffDays < 0;
    case "Today":
      return diffDays === 0;
    case "Tomorrow":
      return diffDays === 1;
    case "Next2Days":
      return diffDays >= 1 && diffDays <= 2;
    case "NextWeek":
      return diffDays >= 1 && diffDays <= 7;
    case "Later":
      return diffDays > 7;
    case "NoDueDate":
      return false;
    default:
      return true;
  }
}

function behaviorIssue_render(tasks) {
  const container = document.getElementById("behaviorIssue_taskList");
  container.innerHTML = "";
  SHOW_SPECIFIC_DIV("behaviorIssueListPopup");

  if (!tasks.length) {
    container.innerHTML = `
      <div class="behavIssue_emptyState">
        No Behavioural Issues match the selected filters.
      </div>
    `;
    return;
  }

  tasks.forEach((task, index) => {
    const dueDate = behaviorIssue_dueDateInfo(task.dueDate);
    const canReviewExtension =
      String(task.extStatus || "").trim().toLowerCase() === "pending" &&
      task.reviewerName === selectedDevoteeName;

    let actions;
    if (task.status === "Due Date Ext Req") {
      actions = `
        <button class="behavIssue_button behavIssue_editButton" ${canReviewExtension ? "" : "disabled"}
          onclick="${canReviewExtension ? `behaviorIssue_reviewExtension('${task.taskId}', 'Rejected')` : ""}">Reject Extension</button>
        <button class="behavIssue_button behavIssue_closeButton" ${canReviewExtension ? "" : "disabled"}
          onclick="${canReviewExtension ? `behaviorIssue_reviewExtension('${task.taskId}', 'Approved')` : ""}">Approve Extension</button>
      `;
    } else if (task.status === "In Review") {
      actions = `
        <button class="behavIssue_button behavIssue_editButton" ${task.canReview ? "" : "disabled"}
          onclick="${task.canReview ? `behaviorIssue_updateStatus('${task.taskId}', 'Move Back')` : ""}">Move Back</button>
        <button class="behavIssue_button behavIssue_closeButton" ${task.canReview ? "" : "disabled"}
          onclick="${task.canReview ? `behaviorIssue_updateStatus('${task.taskId}', 'Closed')` : ""}">Close</button>
      `;
    } else {
      actions = `
        <button class="behavIssue_button behavIssue_viewButton" ${task.canReview ? "" : "disabled"}
          onclick="${task.canReview ? `behaviorIssue_openOwnerUpdate('${task.taskId}')` : ""}">Update Owner</button>
        <button class="behavIssue_button behavIssue_editButton" ${task.canReview ? "" : "disabled"}
          onclick="${task.canReview ? `behaviorIssue_updateStatus('${task.taskId}', 'Closed')` : ""}">Closed</button>
      `;
    }

    actions += `
      <button class="behavIssue_button behavIssue_incidentButton"
        onclick="behaviorIssue_openIncident('${task.taskId}')">Raise Incident</button>
    `;

    if (canReviewExtension && task.status !== "Due Date Ext Req") {
      actions += `
        <button class="behavIssue_button behavIssue_closeButton"
          onclick="behaviorIssue_reviewExtension('${task.taskId}', 'Approved')">Approve Extension</button>
        <button class="behavIssue_button behavIssue_editButton"
          onclick="behaviorIssue_reviewExtension('${task.taskId}', 'Rejected')">Reject Extension</button>
      `;
    }

    container.innerHTML += `
      <article class="behavIssue_card">
        <div class="behavIssue_cardHeader" onclick="behaviorIssue_toggleAccordion(this)">
          <div class="behavIssue_cardTop">
            <div class="behavIssue_titleArea">
              <span class="behavIssue_cardNumber">Issue ${index + 1}</span>
              <div class="behavIssue_description">${behaviorIssue_lineBreaks(task.actionDescription)}</div>
              <div class="behavIssue_metadata">
                <span class="behavIssue_status ${behaviorIssue_statusClass(task.status)}">${task.status}</span>
                <span class="behavIssue_dueDate ${dueDate.className}">${dueDate.text}</span>
              </div>
              <span class="behavIssue_owner" title="Task Owner">
                Owner: ${behaviorIssue_lineBreaks(task.actionOwnerName || "No Owner")}
              </span>
            </div>
            <div class="behavIssue_arrow" aria-hidden="true">▶</div>
          </div>
        </div>
        <div class="behavIssue_details">
          <div class="behavIssue_detailsInner">
            <div class="behavIssue_detailGrid">
              ${behaviorIssue_detail("Task Owner", task.actionOwnerName)}
              ${behaviorIssue_detail("Created By", task.createdBy)}
              ${behaviorIssue_detail("Task Id", task.taskId)}
              ${behaviorIssue_detail("Action Owner Comment", task.remarks)}
              ${behaviorIssue_detail("Due Date", behaviorIssue_formatDate(task.dueDate))}
              ${behaviorIssue_detail("Student Name", behaviorIssue_studentNames(task.studentName))}
            </div>
            <label class="behavIssue_commentLabel" for="behaviorIssue_comment_${task.taskId}">
              Comment <span style="color:red">*</span>
            </label>
            <textarea id="behaviorIssue_comment_${task.taskId}" class="behavIssue_commentBox"
              placeholder="Enter your comment..."></textarea>
            <div class="behavIssue_actions">
              ${task.uploadedImage ? `<button class="behavIssue_button behavIssue_viewButton" onclick="window.open('${task.uploadedImage}')">View Attachment</button>` : ""}
              ${actions}
            </div>
          </div>
        </div>
      </article>
    `;
  });
}

function behaviorIssue_detail(title, value) {
  return `
    <div class="behavIssue_detailBox">
      <div class="behavIssue_detailTitle">${title}</div>
      <div class="behavIssue_detailValue">${behaviorIssue_lineBreaks(value || "-")}</div>
    </div>
  `;
}

function behaviorIssue_studentNames(value) {
  return String(value || "")
    .split(",")
    .map((student) => student.trim())
    .filter(Boolean)
    .join("\n");
}

function behaviorIssue_lineBreaks(value) {
  return String(value || "").replace(/\r\n/g, "<br>").replace(/\n/g, "<br>");
}

function behaviorIssue_statusClass(status) {
  if (status === "Open") return "behavIssue_statusOpen";
  if (status === "In Review") return "behavIssue_statusInReview";
  if (status === "Due Date Ext Req") return "behavIssue_statusExtension";
  if (status === "Incident Raised") return "behavIssue_statusIncident";
  return "behavIssue_statusProgress";
}

function behaviorIssue_dueDateInfo(value) {
  if (!value) return { text: "No Due Date", className: "behavIssue_dueNone" };
  const parts = String(value).trim().split("/");
  if (parts.length !== 3) return { text: "Invalid Due Date", className: "behavIssue_dueNone" };

  const due = new Date(Number(parts[2]), Number(parts[1]) - 1, Number(parts[0]));
  due.setHours(0, 0, 0, 0);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const diff = Math.round((due.getTime() - today.getTime()) / 86400000);

  if (diff < 0) {
    const days = Math.abs(diff);
    return {
      text: `Due Date: ${value} · Overdue by ${days} day${days === 1 ? "" : "s"}`,
      className: "behavIssue_dueOverdue",
    };
  }
  if (diff === 0) return { text: `Due Date: ${value} · Due Today`, className: "behavIssue_dueToday" };
  if (diff === 1) return { text: `Due Date: ${value} · Due Tomorrow`, className: "behavIssue_dueTomorrow" };
  return { text: `Due Date: ${value} · Due in ${diff} days`, className: "behavIssue_dueUpcoming" };
}

function behaviorIssue_formatDate(value) {
  if (!value) return "-";
  const parts = String(value).trim().split("/");
  if (parts.length === 3) {
    return formatDate(`${parts[2]}-${parts[1].padStart(2, "0")}-${parts[0].padStart(2, "0")}`);
  }
  return formatDate(String(value).slice(0, 10));
}

function behaviorIssue_toggleAccordion(header) {
  const card = header.closest(".behavIssue_card");
  const wasOpen = card.classList.contains("behavIssue_active");
  document
    .querySelectorAll("#behaviorIssue_taskList .behavIssue_card")
    .forEach((item) => item.classList.remove("behavIssue_active"));
  if (!wasOpen) card.classList.add("behavIssue_active");
}

function behaviorIssue_openIncident(taskId) {
  const task = behaviorIssue_data.find(
    (item) => String(item.taskId) === String(taskId),
  );
  if (!task) {
    SHOW_ERROR_POPUP("Behavior issue not found.");
    return;
  }

  behaviorIssue_incidentTaskId = String(task.taskId);
  document.getElementById("behavIssue_incidentStudent").textContent =
    behaviorIssue_studentNames(task.studentName).replace(/\n/g, ", ") || "-";
  document.getElementById("behavIssue_incidentTask").textContent =
    task.actionDescription || "-";
  document.getElementById("behavIssue_incidentCreatedDate").textContent =
    behaviorIssue_formatDate(task.date);
  document.getElementById("behavIssue_incidentHandler").textContent =
    selectedDevoteeName || "-";
  document.getElementById("behavIssue_incidentComment").value = "";
  document
    .querySelectorAll("#behaviorIssueIncidentPopup .behavIssue_incidentCheckbox")
    .forEach((checkbox) => {
      checkbox.checked = false;
    });

  SHOW_SPECIFIC_DIV("behaviorIssueIncidentPopup");
}

function behaviorIssue_closeIncident() {
  behaviorIssue_incidentTaskId = "";
  SHOW_SPECIFIC_DIV("behaviorIssueListPopup");
}

async function behaviorIssue_submitIncident() {
  const task = behaviorIssue_data.find(
    (item) => String(item.taskId) === behaviorIssue_incidentTaskId,
  );
  if (!task) {
    SHOW_ERROR_POPUP("Behavior issue not found.");
    return;
  }

  const incidentTypes = Array.from(
    document.querySelectorAll(
      "#behaviorIssueIncidentPopup .behavIssue_incidentCheckbox:checked",
    ),
  ).map((checkbox) => checkbox.value);

  if (!incidentTypes.length) {
    SHOW_INFO_POPUP("Please select at least one incident type.");
    return;
  }

  const payload = {
    taskId: task.taskId,
    studentName: task.studentName || "",
    taskName: task.actionDescription || "",
    createdDate: task.date || "",
    createdBy: task.createdBy || "",
    handledBy: selectedDevoteeName || "",
    incidentTypes,
    comment: document
      .getElementById("behavIssue_incidentComment")
      .value.trim(),
    status: "Incident Raised",
  };

  const response = await CALL_API("SAVE_BEHAVIOURAL_ISSUES_INCIDENT", payload);
  SHOW_SUCCESS_POPUP("Incident payload logged.");
  task.status = "Incident Raised";
  task.canReview = false;
  behaviorIssue_closeIncident();
  behaviorIssue_applyFilters();
  
}

function behaviorIssue_openOwnerUpdate(taskId) {
  const task = behaviorIssue_data.find(
    (item) => String(item.taskId) === String(taskId),
  );
  if (!task) {
    SHOW_ERROR_POPUP("Behavior issue not found.");
    return;
  }

  behaviorIssue_ownerUpdateTaskId = String(task.taskId);
  behaviorIssue_selectedOwner = "";
  behaviorIssue_updateRequest = null;
  behaviorIssue_initializeOwnerSearch();

  document.getElementById("behavIssue_updateTask").textContent =
    task.actionDescription || "-";
  document.getElementById("behavIssue_updateCategory").textContent =
    task.ticketFor || "-";
  document.getElementById("behavIssue_previousDueDate").textContent =
    behaviorIssue_formatDate(task.dueDate);
  document.getElementById("behavIssue_currentOwner").textContent =
    task.actionOwnerName || "-";
  document.getElementById("behavIssue_updatedOwnerInput").value = "";
  document.getElementById("behavIssue_updatedOwnerClear").style.display =
    "none";
  document.getElementById("behavIssue_updatedOwnerResults").style.display =
    "none";

  const dueDateInput = document.getElementById("behavIssue_updatedDueDate");
  dueDateInput.value = "";
  dueDateInput.min = behaviorIssue_getNextDate(task.dueDate);
  document.getElementById("behavIssue_payloadPreview").hidden = true;
  document.getElementById("behavIssue_payloadJson").textContent = "";

  SHOW_SPECIFIC_DIV("behaviorIssueUpdateOwnerPopup");
}

function behaviorIssue_initializeOwnerSearch() {
  const input = document.getElementById("behavIssue_updatedOwnerInput");
  const clearButton = document.getElementById("behavIssue_updatedOwnerClear");
  const results = document.getElementById("behavIssue_updatedOwnerResults");

  if (!behaviorIssue_ownerSearchInitialized) {
    results.innerHTML = "";
    SEWAKARTA_LIST.forEach((name) => {
      const option = document.createElement("li");
      option.dataset.value = name;
      option.textContent = name;
      results.appendChild(option);
    });

    input.addEventListener("input", () => {
      behaviorIssue_selectedOwner = "";
      document.getElementById("behavIssue_payloadPreview").hidden = true;
      const search = input.value.trim().toLowerCase();
      const options = Array.from(results.querySelectorAll("li"));
      options.forEach((option) => {
        option.style.display = option.dataset.value.toLowerCase().includes(search)
          ? ""
          : "none";
      });
      results.style.display = options.some(
        (option) => option.style.display !== "none",
      )
        ? "block"
        : "none";
      clearButton.style.display = input.value ? "block" : "none";
    });

    results.addEventListener("click", (event) => {
      const option = event.target.closest("li");
      if (!option) return;
      behaviorIssue_selectedOwner = option.dataset.value;
      input.value = behaviorIssue_selectedOwner;
      results.style.display = "none";
      clearButton.style.display = "block";
      document.getElementById("behavIssue_payloadPreview").hidden = true;
    });

    clearButton.addEventListener("click", () => {
      input.value = "";
      behaviorIssue_selectedOwner = "";
      clearButton.style.display = "none";
      results.style.display = "none";
      document.getElementById("behavIssue_payloadPreview").hidden = true;
      input.focus();
    });

    input.addEventListener("focus", () => {
      if (!input.value) {
        results.querySelectorAll("li").forEach((option) => {
          option.style.display = "";
        });
        results.style.display = "block";
      }
    });

    behaviorIssue_ownerSearchInitialized = true;
  }
}

function behaviorIssue_getNextDate(dateValue) {
  const parts = String(dateValue || "").trim().split("/");
  if (parts.length !== 3) return "";
  const date = new Date(
    Number(parts[2]),
    Number(parts[1]) - 1,
    Number(parts[0]),
  );
  if (Number.isNaN(date.getTime())) return "";
  date.setDate(date.getDate() + 1);
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

function behaviorIssue_buildUpdatePayload(task, owner, dueDate) {
  return {
    taskId: task.taskId,
    actionOwnerName: owner || task.actionOwnerName,
    dueDate: dueDate || task.dueDate,
    updatedBy: selectedDevoteeName,
  };
}

async function behaviorIssue_prepareOwnerUpdate() {
  const task = behaviorIssue_data.find(
    (item) => String(item.taskId) === behaviorIssue_ownerUpdateTaskId,
  );
  if (!task) {
    SHOW_ERROR_POPUP("Behavior issue not found.");
    return;
  }

  const inputOwner = document
    .getElementById("behavIssue_updatedOwnerInput")
    .value.trim();
  const dueDateInput = document.getElementById("behavIssue_updatedDueDate");
  const dueDate = dueDateInput.value;
  const ownerChanged = Boolean(
    behaviorIssue_selectedOwner &&
      inputOwner === behaviorIssue_selectedOwner &&
      behaviorIssue_selectedOwner !== task.actionOwnerName,
  );
  const dueDateChanged = Boolean(dueDate && dueDate !== task.dueDate);

  if (inputOwner && (!behaviorIssue_selectedOwner || inputOwner !== behaviorIssue_selectedOwner)) {
    SHOW_INFO_POPUP("Please select an owner from the search results.");
    return;
  }
  if (!ownerChanged && !dueDateChanged) {
    SHOW_INFO_POPUP("Please update the owner or the due date.");
    return;
  }
  if (dueDateChanged && dueDateInput.min && dueDate < dueDateInput.min) {
    SHOW_INFO_POPUP("The updated due date must be after the previous due date.");
    return;
  }

  const payload = behaviorIssue_buildUpdatePayload(
    task,
    ownerChanged ? behaviorIssue_selectedOwner : "",
    dueDateChanged ? dueDate : "",
  );
  const submitButton = document.querySelector(
    "#behaviorIssueUpdateOwnerPopup .behavIssue_prepareButton",
  );
  if (submitButton) submitButton.disabled = true;

  try {
    const response = await CALL_API("UPDATE_BEHAVIOR_ISSUE", payload);
    if (!response?.status) {
      SHOW_ERROR_POPUP(
        response?.message || "Unable to update the behavior issue.",
      );
      return;
    }

    task.actionOwnerName = payload.actionOwnerName;
    task.dueDate = payload.dueDate;
    task.canReview =
      (["Pending", "In Progress"].includes(task.status) &&
        behaviorIssue_normalizeName(task.actionOwnerName) ===
          behaviorIssue_normalizeName(selectedDevoteeName)) ||
      (["In Review", "Due Date Ext Req"].includes(task.status) &&
        behaviorIssue_normalizeName(task.reviewerName) ===
          behaviorIssue_normalizeName(selectedDevoteeName));

    behaviorIssue_closeOwnerUpdate();
    behaviorIssue_applyFilters();
    SHOW_SUCCESS_POPUP("Behavior issue updated successfully.");
  } finally {
    if (submitButton) submitButton.disabled = false;
  }
}

function behaviorIssue_closeOwnerUpdate() {
  behaviorIssue_ownerUpdateTaskId = "";
  behaviorIssue_updateRequest = null;
  SHOW_SPECIFIC_DIV("behaviorIssueListPopup");
}

async function behaviorIssue_updateStatus(taskId, newStatus) {
  const comment = document
    .getElementById(`behaviorIssue_comment_${taskId}`)
    .value.trim();
  if (!comment) {
    SHOW_INFO_POPUP("Please enter a comment.");
    return;
  }

  const task = behaviorIssue_data.find((item) => String(item.taskId) === String(taskId));
  if (!task) {
    SHOW_ERROR_POPUP("Task not found.");
    return;
  }

  const response = await CALL_API("UPDATE_TASK_STATUS", {
    taskId: task.taskId,
    comment,
    status: newStatus,
  });
  if (!response?.status) return;

  if (newStatus === "Move Back") {
    task.status = "In Progress";
    task.reviewerComment = comment;
  } else if (newStatus === "Closed") {
    task.status = "Closed";
    task.reviewerComment = comment;
  } else {
    task.status = newStatus;
    task.remarks = comment;
  }
  task.canReview =
    (["Pending", "In Progress"].includes(task.status) &&
      behaviorIssue_normalizeName(task.actionOwnerName) === behaviorIssue_normalizeName(selectedDevoteeName)) ||
    (task.status === "In Review" &&
      behaviorIssue_normalizeName(task.reviewerName) === behaviorIssue_normalizeName(selectedDevoteeName));

  SHOW_SUCCESS_POPUP("Task updated successfully.");
  behaviorIssue_applyFilters();
}

async function behaviorIssue_reviewExtension(taskId, decision) {
  const task = behaviorIssue_data.find((item) => String(item.taskId) === String(taskId));
  if (!task) {
    SHOW_ERROR_POPUP("Task not found.");
    return;
  }
  if (
    String(task.extStatus || "").trim().toLowerCase() !== "pending" ||
    task.reviewerName !== selectedDevoteeName
  ) {
    SHOW_ERROR_POPUP("You are not allowed to review this extension request.");
    return;
  }

  const response = await CALL_API(API_TYPE_CONSTANT.REVIEW_DUE_DATE_EXTENSION, {
    taskId: task.taskId,
    extStatus: decision,
    reviewedBy: selectedDevoteeName,
    requestedDueDate: task.extReqDueDate,
  });
  if (!response?.status) return;

  task.status = "Pending";
  task.extStatus = decision;
  behaviorIssue_applyFilters();
  SHOW_SUCCESS_POPUP(`Extension request ${decision.toLowerCase()}.`);
}
