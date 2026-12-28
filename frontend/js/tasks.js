// To-do list on the timer page.
// A task looks like this: { text, checked, current }
// "current" is the task you are working on now. It is shown above the clock.
const taskForm = document.getElementById("taskForm");
const userinput = document.getElementById("userinput");
const Tasklist = document.getElementById("Tasklist");
const taskHint = document.getElementById("taskHint");
const currentTask = document.getElementById("currentTask");
const listbox = document.getElementById("listbox");
const openTasks = document.getElementById("openTasks");

let tasks = [];

/* ---------- save and load ---------- */

function loadTasks() {
  tasks = JSON.parse(localStorage.getItem("tasks") || "[]");
  chooseCurrent();
  showList();
}

// call this after every change
function saveTasks() {
  chooseCurrent();
  localStorage.setItem("tasks", JSON.stringify(tasks));
  showList();
}

// makes task the current one
function setCurrent(task) {
  tasks.forEach((t) => (t.current = t === task));
}

// if the current task is done or deleted, take the first open one
function chooseCurrent() {
  const hasCurrent = tasks.some((task) => task.current && !task.checked);
  if (!hasCurrent) setCurrent(tasks.find((task) => !task.checked));
}

/* ---------- show the list ---------- */

function createButton(className, text, label, onClick) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = className;
  button.textContent = text;
  if (label) button.setAttribute("aria-label", label);
  button.addEventListener("click", onClick);
  return button;
}

function createRow(task, index) {
  const li = document.createElement("li");
  li.classList.toggle("checked", task.checked);
  li.classList.toggle("current", Boolean(task.current));

  const checkLabel = `${task.checked ? "Mark not done" : "Mark done"}: ${task.text}`;
  const checkbtn = createButton("task-check", "", checkLabel, () => {
    task.checked = !task.checked;
    saveTasks();
    focusRow(index, ".task-check");
  });

  const textbtn = createButton("task-text", task.text, "", () => {
    if (task.checked) return;
    setCurrent(task);
    saveTasks();
    focusRow(index, ".task-text");
  });

  const deletebtn = createButton(
    "task-delete",
    "×",
    `Delete: ${task.text}`,
    () => {
      tasks = tasks.filter((t) => t !== task);
      saveTasks();
      userinput.focus();
    },
  );

  li.append(checkbtn, textbtn, deletebtn);
  return li;
}

function showList() {
  Tasklist.replaceChildren(...tasks.map(createRow));
  taskHint.textContent = tasks.length
    ? "Click a task to work on it now."
    : "Nothing here yet. Add what you want to finish.";

  const task = tasks.find((t) => t.current);
  currentTask.textContent = task ? task.text : "What are you working on?";
}

// showList() makes the rows again, so put the keyboard focus back
function focusRow(index, selector) {
  Tasklist.children[index]?.querySelector(selector).focus();
}

/* ---------- add a task ---------- */

taskForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const text = userinput.value.trim();
  if (text === "") return showGlassAlert("Enter a task please", "warning");
  tasks.push({ text, checked: false });
  userinput.value = "";
  saveTasks();
  userinput.focus(); // ready for the next task
});

/* ---------- open and close the panel ---------- */

// the panel is closed until you click the task above the clock, or "Tasks"
function showPanel(show) {
  listbox.hidden = !show;
  openTasks.setAttribute("aria-expanded", show);
  openTasks.setAttribute("aria-pressed", show);
  if (show) userinput.focus(); // ready to write
}

openTasks.addEventListener("click", () => showPanel(listbox.hidden));
currentTask.addEventListener("click", () => showPanel(true));

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") showPanel(false);
});

// a click outside the panel closes it
document.addEventListener("pointerdown", (event) => {
  if (!event.target.closest("#listbox, #openTasks, #currentTask")) {
    showPanel(false);
  }
});

/* ---------- start ---------- */

loadTasks();

// tasks changed in another tab
window.addEventListener("storage", (event) => {
  if (event.key === "tasks") loadTasks();
});
