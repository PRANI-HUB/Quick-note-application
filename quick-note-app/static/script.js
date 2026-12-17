"use strict";

const state = {
    notes: [],
    searchQuery: "",
    editingNoteId: null,
    pendingDeleteId: null,
    bannerTimeoutId: null,
};

const elements = {
    noteForm: document.getElementById("note-form"),
    noteInput: document.getElementById("note-input"),
    saveNoteBtn: document.getElementById("save-note-btn"),
    searchInput: document.getElementById("search-input"),
    clearSearchBtn: document.getElementById("clear-search-btn"),
    totalNotesCount: document.getElementById("total-notes-count"),
    totalNotesLabel: document.getElementById("total-notes-label"),
    statusBanner: document.getElementById("status-banner"),
    statusMessage: document.getElementById("status-message"),
    filterStatus: document.getElementById("filter-status"),
    loadingState: document.getElementById("loading-state"),
    emptyState: document.getElementById("empty-state"),
    emptyStateTitle: document.getElementById("empty-state-title"),
    emptyStateText: document.getElementById("empty-state-text"),
    notesGrid: document.getElementById("notes-grid"),
    deleteModal: document.getElementById("delete-modal"),
    cancelDeleteBtn: document.getElementById("cancel-delete-btn"),
    confirmDeleteBtn: document.getElementById("confirm-delete-btn"),
};

/**
 * Display a temporary success or error banner.
 */
function showStatus(message, type = "success") {
    if (state.bannerTimeoutId !== null) {
        clearTimeout(state.bannerTimeoutId);
    }

    elements.statusMessage.textContent = message;
    elements.statusBanner.className = `status-banner ${type}`;
    elements.statusBanner.classList.remove("hidden");

    state.bannerTimeoutId = setTimeout(() => {
        elements.statusBanner.classList.add("hidden");
    }, 4000);
}

/**
 * Parse a SQLite UTC timestamp (YYYY-MM-DD HH:MM:SS) and format it for display.
 */
function formatTimestamp(rawTimestamp) {
    if (!rawTimestamp) {
        return "Just now";
    }

    const isoCandidate = rawTimestamp.includes("T")
        ? rawTimestamp
        : `${rawTimestamp.replace(" ", "T")}Z`;
    const parsedDate = new Date(isoCandidate);

    if (Number.isNaN(parsedDate.getTime())) {
        return rawTimestamp;
    }

    return parsedDate.toLocaleString(undefined, {
        year: "numeric",
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
    });
}

/**
 * Update the total saved notes counter in the header.
 */
function updateNotesCounter() {
    const count = state.notes.length;
    elements.totalNotesCount.textContent = String(count);
    elements.totalNotesLabel.textContent = count === 1 ? "Note" : "Notes";
}

/**
 * Return notes filtered by the current search query.
 */
function getFilteredNotes() {
    const query = state.searchQuery.trim().toLowerCase();
    if (!query) {
        return state.notes;
    }
    return state.notes.filter((note) => note.text.toLowerCase().includes(query));
}

/**
 * Create an inline SVG icon element.
 */
function createIcon(pathMarkup) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "2");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    svg.setAttribute("aria-hidden", "true");
    svg.classList.add("btn-icon");
    svg.innerHTML = pathMarkup;
    return svg;
}

const ICONS = {
    edit: '<path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>',
    delete: '<polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>',
};

/**
 * Build a single note card DOM element (either read view or inline edit mode).
 */
function createNoteCard(note) {
    const card = document.createElement("article");
    card.className = "note-card";
    card.dataset.noteId = String(note.id);

    if (state.editingNoteId === note.id) {
        const editForm = document.createElement("form");
        editForm.className = "edit-form";

        const textarea = document.createElement("textarea");
        textarea.className = "edit-textarea";
        textarea.value = note.text;
        textarea.setAttribute("aria-label", "Edit note content");

        const errorText = document.createElement("p");
        errorText.className = "edit-error hidden";

        const actions = document.createElement("div");
        actions.className = "edit-actions";

        const cancelBtn = document.createElement("button");
        cancelBtn.type = "button";
        cancelBtn.className = "btn btn-secondary btn-card";
        cancelBtn.textContent = "Cancel";
        cancelBtn.addEventListener("click", () => {
            state.editingNoteId = null;
            renderNotes();
        });

        const saveBtn = document.createElement("button");
        saveBtn.type = "submit";
        saveBtn.className = "btn btn-primary btn-card";
        saveBtn.textContent = "Save";

        actions.append(cancelBtn, saveBtn);
        editForm.append(textarea, errorText, actions);

        editForm.addEventListener("submit", async (event) => {
            event.preventDefault();
            const updatedText = textarea.value.trim();
            if (!updatedText) {
                errorText.textContent = "Note cannot be empty or whitespace only.";
                errorText.classList.remove("hidden");
                textarea.focus();
                return;
            }

            errorText.classList.add("hidden");
            saveBtn.disabled = true;
            cancelBtn.disabled = true;
            saveBtn.textContent = "Saving...";

            try {
                await updateNote(note.id, updatedText);
            } catch (err) {
                errorText.textContent = err.message || "Failed to update note.";
                errorText.classList.remove("hidden");
                saveBtn.disabled = false;
                cancelBtn.disabled = false;
                saveBtn.textContent = "Save";
            }
        });

        textarea.addEventListener("keydown", (event) => {
            if (event.key === "Escape") {
                state.editingNoteId = null;
                renderNotes();
            }
        });

        card.appendChild(editForm);

        requestAnimationFrame(() => {
            textarea.focus();
            textarea.setSelectionRange(textarea.value.length, textarea.value.length);
        });

        return card;
    }

    const content = document.createElement("p");
    content.className = "note-content";
    content.textContent = note.text;

    const footer = document.createElement("div");
    footer.className = "note-card-footer";

    const timestamp = document.createElement("time");
    timestamp.className = "note-timestamp";
    timestamp.dateTime = note.created_at || "";
    timestamp.textContent = formatTimestamp(note.created_at);

    const actions = document.createElement("div");
    actions.className = "note-actions";

    const editBtn = document.createElement("button");
    editBtn.type = "button";
    editBtn.className = "btn btn-card btn-edit";
    editBtn.append(createIcon(ICONS.edit), document.createTextNode("Edit"));
    editBtn.addEventListener("click", () => {
        state.editingNoteId = note.id;
        renderNotes();
    });

    const deleteBtn = document.createElement("button");
    deleteBtn.type = "button";
    deleteBtn.className = "btn btn-card btn-delete";
    deleteBtn.append(createIcon(ICONS.delete), document.createTextNode("Delete"));
    deleteBtn.addEventListener("click", () => {
        openDeleteModal(note.id);
    });

    actions.append(editBtn, deleteBtn);
    footer.append(timestamp, actions);
    card.append(content, footer);

    return card;
}

/**
 * Render the notes grid and empty/filter states.
 */
function renderNotes() {
    updateNotesCounter();
    const filteredNotes = getFilteredNotes();
    const hasSearch = state.searchQuery.trim().length > 0;

    if (hasSearch) {
        elements.filterStatus.textContent = `Showing ${filteredNotes.length} of ${state.notes.length}`;
        elements.filterStatus.classList.remove("hidden");
    } else {
        elements.filterStatus.classList.add("hidden");
    }

    elements.notesGrid.innerHTML = "";

    if (filteredNotes.length === 0) {
        elements.emptyState.classList.remove("hidden");
        if (hasSearch && state.notes.length > 0) {
            elements.emptyStateTitle.textContent = "No matching notes found";
            elements.emptyStateText.textContent = `No notes matched "${state.searchQuery.trim()}". Try another keyword or clear your search.`;
        } else {
            elements.emptyStateTitle.textContent = "No notes yet";
            elements.emptyStateText.textContent = "Write your first note above and click Save Note to keep it safe.";
        }
        return;
    }

    elements.emptyState.classList.add("hidden");
    const fragment = document.createDocumentFragment();
    for (const note of filteredNotes) {
        fragment.appendChild(createNoteCard(note));
    }
    elements.notesGrid.appendChild(fragment);
}

/**
 * Perform a JSON fetch call and throw a descriptive Error on failure.
 */
async function apiRequest(url, options = {}) {
    const response = await fetch(url, {
        headers: {
            "Content-Type": "application/json",
            ...(options.headers || {}),
        },
        ...options,
    });

    let data = null;
    try {
        data = await response.json();
    } catch {
        data = null;
    }

    if (!response.ok) {
        const message = (data && data.error) || `Request failed with status ${response.status}.`;
        throw new Error(message);
    }

    return data;
}

/**
 * Load all notes from GET /notes.
 */
async function loadNotes() {
    elements.loadingState.classList.remove("hidden");
    elements.emptyState.classList.add("hidden");

    try {
        const notes = await apiRequest("/notes");
        state.notes = Array.isArray(notes) ? notes : [];
        renderNotes();
    } catch (err) {
        showStatus(err.message || "Unable to load saved notes.", "error");
        renderNotes();
    } finally {
        elements.loadingState.classList.add("hidden");
    }
}

/**
 * Create a new note via POST /notes.
 */
async function createNote(text) {
    const savedNote = await apiRequest("/notes", {
        method: "POST",
        body: JSON.stringify({ text }),
    });

    state.notes.unshift(savedNote);
    renderNotes();
    showStatus("Note saved successfully!", "success");
}

/**
 * Update an existing note via PUT /notes/<id>.
 */
async function updateNote(noteId, text) {
    const updatedNote = await apiRequest(`/notes/${noteId}`, {
        method: "PUT",
        body: JSON.stringify({ text }),
    });

    const index = state.notes.findIndex((item) => item.id === noteId);
    if (index !== -1) {
        state.notes[index] = updatedNote;
    }
    state.editingNoteId = null;
    renderNotes();
    showStatus("Note updated successfully!", "success");
}

/**
 * Open the delete confirmation modal.
 */
function openDeleteModal(noteId) {
    state.pendingDeleteId = noteId;
    elements.deleteModal.classList.remove("hidden");
    elements.confirmDeleteBtn.focus();
}

/**
 * Close the delete confirmation modal.
 */
function closeDeleteModal() {
    state.pendingDeleteId = null;
    elements.confirmDeleteBtn.disabled = false;
    elements.confirmDeleteBtn.textContent = "Delete Note";
    elements.deleteModal.classList.add("hidden");
}

/**
 * Delete a note permanently via DELETE /notes/<id>.
 */
async function confirmDeleteNote() {
    if (state.pendingDeleteId === null) {
        return;
    }

    const noteId = state.pendingDeleteId;
    elements.confirmDeleteBtn.disabled = true;
    elements.confirmDeleteBtn.textContent = "Deleting...";

    try {
        await apiRequest(`/notes/${noteId}`, { method: "DELETE" });
        state.notes = state.notes.filter((note) => note.id !== noteId);
        if (state.editingNoteId === noteId) {
            state.editingNoteId = null;
        }
        closeDeleteModal();
        renderNotes();
        showStatus("Note deleted permanently.", "success");
    } catch (err) {
        closeDeleteModal();
        showStatus(err.message || "Failed to delete note.", "error");
    }
}

// Form submission handler
elements.noteForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const rawText = elements.noteInput.value;
    const cleanedText = rawText.trim();

    if (!cleanedText) {
        showStatus("Please write something before saving your note.", "error");
        elements.noteInput.focus();
        return;
    }

    elements.saveNoteBtn.disabled = true;
    const labelSpan = elements.saveNoteBtn.querySelector("span");
    const originalLabel = labelSpan ? labelSpan.textContent : "Save Note";
    if (labelSpan) {
        labelSpan.textContent = "Saving...";
    }

    try {
        await createNote(cleanedText);
        elements.noteInput.value = "";
        elements.noteInput.focus();
    } catch (err) {
        showStatus(err.message || "Failed to save note.", "error");
    } finally {
        elements.saveNoteBtn.disabled = false;
        if (labelSpan) {
            labelSpan.textContent = originalLabel;
        }
    }
});

// Keyboard shortcut: Ctrl+Enter or Cmd+Enter to save note
elements.noteInput.addEventListener("keydown", (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
        event.preventDefault();
        elements.noteForm.requestSubmit();
    }
});

// Live search filtering
elements.searchInput.addEventListener("input", (event) => {
    state.searchQuery = event.target.value;
    elements.clearSearchBtn.classList.toggle("hidden", state.searchQuery.length === 0);
    renderNotes();
});

elements.clearSearchBtn.addEventListener("click", () => {
    state.searchQuery = "";
    elements.searchInput.value = "";
    elements.clearSearchBtn.classList.add("hidden");
    elements.searchInput.focus();
    renderNotes();
});

// Delete modal actions
elements.cancelDeleteBtn.addEventListener("click", closeDeleteModal);
elements.confirmDeleteBtn.addEventListener("click", confirmDeleteNote);
elements.deleteModal.addEventListener("click", (event) => {
    if (event.target === elements.deleteModal) {
        closeDeleteModal();
    }
});

document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !elements.deleteModal.classList.contains("hidden")) {
        closeDeleteModal();
    }
});

// Initial load
document.addEventListener("DOMContentLoaded", loadNotes);
