
// ======================================
// 1. SUPABASE CONNECTION
// ======================================

const SUPABASE_URL = "https://votkchpyidlegdlxjjim.supabase.co";

const SUPABASE_PUBLISHABLE_KEY =
    "sb_publishable_Z0mntDOM4kuG6SOKGEKFNw_n0T6w-jN";

const supabaseClient = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_PUBLISHABLE_KEY
);


// ======================================
// 2. TASK DATA
// ======================================

let tasks = JSON.parse(localStorage.getItem("myTasks")) || [];

tasks = tasks.map(task => ({
    ...task,
    title: String(task.title || ""),
    completed: Boolean(task.completed)
}));

let userId = null;


// ======================================
// 3. ELEMENTS
// ======================================

const authSection = document.getElementById("authSection");
const trackerSection = document.getElementById("trackerSection");
const authMessage = document.getElementById("authMessage");


// ======================================
// 4. SIGN UP
// ======================================

async function signUp() {
    const email = document.getElementById("authEmail").value.trim();
    const password = document.getElementById("authPassword").value;

    if (!email || !password) {
        authMessage.textContent = "Please enter email and password.";
        return;
    }

    if (password.length < 8) {
        authMessage.textContent = "Password must be at least 8 characters.";
        return;
    }

    authMessage.textContent = "Creating your account...";

    try {
        const { data, error } = await supabaseClient.auth.signUp({
            email,
            password
        });

        if (error) throw error;

        if (data.session) {
            authMessage.textContent = "Account created successfully!";
            await checkLogin();
        } else {
            authMessage.textContent =
                "Account created! Please check your email to confirm your account.";
        }

    } catch (error) {
        authMessage.textContent = error.message;
        console.error("Signup error:", error);
    }
}


// ======================================
// 5. LOGIN
// ======================================

async function signIn() {
    const email = document.getElementById("authEmail").value.trim();
    const password = document.getElementById("authPassword").value;

    if (!email || !password) {
        authMessage.textContent = "Please enter email and password.";
        return;
    }

    authMessage.textContent = "Logging in...";

    try {
        const { error } = await supabaseClient.auth.signInWithPassword({
            email,
            password
        });

        if (error) throw error;

        authMessage.textContent = "Login successful!";
        await checkLogin();

    } catch (error) {
        authMessage.textContent = error.message;
        console.error("Login error:", error);
    }
}


// ======================================
// 6. LOGOUT
// ======================================

async function signOut() {
    const { error } = await supabaseClient.auth.signOut();

    if (error) {
        alert(error.message);
        return;
    }

    userId = null;

    authSection.hidden = false;
    trackerSection.hidden = true;

    authMessage.textContent = "Logged out successfully.";
}


// ======================================
// 7. CHECK LOGIN - FIXED
// ======================================

async function checkLogin() {

    try {
        const { data, error } =
            await supabaseClient.auth.getSession();

        if (error) {
            console.error("Session error:", error);
            return;
        }

        // FIRST CHECK WHETHER SESSION EXISTS
        if (!data.session || !data.session.user) {

            userId = null;

            authSection.hidden = false;
            trackerSection.hidden = true;

            console.log("No active login session.");

            return;
        }

        // NOW GET USER ID
        userId = data.session.user.id;

        authSection.hidden = true;
        trackerSection.hidden = false;

        document.getElementById("welcomeUser").textContent =
            "Welcome, " + data.session.user.email + " 💜";

        displayTasks();
        checkDueDateReminders();

        console.log("Logged in successfully:", userId);

    } catch (error) {
        console.error("checkLogin error:", error);
    }
}


// ======================================
// 8. SAVE TASKS
// ======================================

function saveTasks() {
    localStorage.setItem("myTasks", JSON.stringify(tasks));
}


// ======================================
// 9. DISPLAY TASKS
// ======================================

function displayTasks() {

    const taskList = document.getElementById("taskList");

    if (!taskList) return;

    const filter = document.getElementById("taskFilter").value;

    const searchText =
        document.getElementById("searchInput").value.toLowerCase();

    taskList.innerHTML = "";

    const filteredTasks = tasks.filter(task => {

        const matchesSearch =
            String(task.title || "").toLowerCase().includes(searchText);

        const matchesFilter =
            filter === "all" ||
            (filter === "completed" && task.completed) ||
            (filter === "pending" && !task.completed);

        return matchesSearch && matchesFilter;
    });

    filteredTasks.forEach(task => {

        const li = document.createElement("li");

        const checkbox = document.createElement("input");

        checkbox.type = "checkbox";
        checkbox.checked = task.completed;

        checkbox.addEventListener("change", () => {

            task.completed = checkbox.checked;

            saveTasks();
            displayTasks();
        });

        const span = document.createElement("span");

        span.textContent =
            task.title || "Untitled task";

        span.textContent +=
            (task.category ? " [" + task.category + "]" : "") +
            (task.dueDate ? " | Due: " + task.dueDate : "");

        if (task.completed) {
            li.classList.add("completed");
        }

        const deleteBtn = document.createElement("button");

        deleteBtn.textContent = "Delete";

        deleteBtn.addEventListener("click", () => {

            tasks = tasks.filter(t => t.id !== task.id);

            saveTasks();
            displayTasks();
        });

        li.appendChild(checkbox);
        li.appendChild(span);
        li.appendChild(deleteBtn);

        taskList.appendChild(li);
    });

    if (filteredTasks.length === 0) {

        const message = document.createElement("p");

        message.textContent =
            "✨ No tasks found! Add a new task to get started.";

        message.classList.add("empty-message");

        taskList.appendChild(message);
    }

    updateStats();
}


// ======================================
// 10. ADD TASK
// ======================================

function addTask() {

    const input = document.getElementById("taskInput");
    const category = document.getElementById("taskCategory");
    const date = document.getElementById("taskDate");

    const title = input.value.trim();

    if (!title) {
        alert("Please enter a task!");
        return;
    }

    tasks.push({

        id: crypto.randomUUID(),

        title: title,

        category: category.value,

        dueDate: date.value,

        completed: false
    });

    saveTasks();

    input.value = "";
    date.value = "";

    displayTasks();
}


// ======================================
// 11. STATISTICS AND PROGRESS
// ======================================

function updateStats() {

    const total = tasks.length;

    const completed = tasks.filter(
        task => task.completed
    ).length;

    const pending = total - completed;

    const percentage = total === 0
        ? 0
        : Math.round((completed / total) * 100);

    document.getElementById("totalTasks").textContent = total;

    document.getElementById("completedTasks").textContent = completed;

    document.getElementById("pendingTasks").textContent = pending;

    document.getElementById("progressText").textContent =
        percentage + "% Completed";

    document.getElementById("progressFill").style.width =
        percentage + "%";
}


// ======================================
// 12. DUE DATE REMINDERS
// ======================================

function checkDueDateReminders() {

    const today = new Date().toISOString().split("T")[0];

    const dueTasks = tasks.filter(task =>
        task.dueDate === today && !task.completed
    );

    dueTasks.forEach(task => {

        const reminderKey = "reminded_" + task.id;

        if (!localStorage.getItem(reminderKey)) {

            alert("📚 Reminder: " + task.title + " is due today!");

            localStorage.setItem(reminderKey, "yes");
        }
    });
}


// ======================================
// 13. PUSH NOTIFICATIONS
// ======================================

window.enablePushNotifications = async function() {

    if (!("serviceWorker" in navigator) ||
        !("PushManager" in window)) {

        alert("Push notifications are not supported in this browser.");
        return;
    }

    if (!userId) {
        alert("Please log in before enabling notifications.");
        return;
    }

    try {

        const registration = await navigator.serviceWorker.register(
            "/student-task-tracker/service-worker.js"
        );

        await navigator.serviceWorker.ready;

        const permission = await Notification.requestPermission();

        if (permission !== "granted") {
            alert("Please allow notifications.");
            return;
        }

        const VAPID_PUBLIC_KEY =
            "BMcIYb2z449tlXnLUne9AtLw7o8DVQ7EoYYR8XRM2laPGgHDyx_8jT4X13LvLq-CMGMs-MEeP_MfdAAA8kuOfOE";

        function urlBase64ToUint8Array(base64String) {

            const padding = "=".repeat(
                (4 - base64String.length % 4) % 4
            );

            const base64 = (base64String + padding)
                .replace(/-/g, "+")
                .replace(/_/g, "/");

            const rawData = window.atob(base64);

            return Uint8Array.from(
                [...rawData].map(char => char.charCodeAt(0))
            );
        }

        let subscription =
            await registration.pushManager.getSubscription();

        if (!subscription) {

            subscription = await registration.pushManager.subscribe({

                userVisibleOnly: true,

                applicationServerKey:
                    urlBase64ToUint8Array(VAPID_PUBLIC_KEY)
            });
        }

        const subscriptionData = subscription.toJSON();

        console.log("Subscription data:", subscriptionData);

        const response = await fetch(
            "https://student-task-tracker-server.onrender.com/subscribe",
            {
                method: "POST",

                headers: {
                    "Content-Type": "application/json"
                },

                body: JSON.stringify({

                    subscription: subscriptionData,

                    userId: userId
                })
            }
        );

        const result = await response.json();

        console.log("Server response:", response.status, result);

        if (!response.ok) {
            throw new Error(result.error || "Subscription failed");
        }

        alert("Device subscribed successfully! 💜");

    } catch (error) {

        console.error("Notification error:", error);

        alert(
            "Could not enable notifications: " + error.message
        );
    }
};


// ======================================
// 14. SEND TEST NOTIFICATION
// ======================================

window.sendTestNotification = async function() {

    if (!userId) {
        alert("Please log in first.");
        return;
    }

    try {

        const response = await fetch(
            "https://student-task-tracker-server.onrender.com/send-notification",
            {
                method: "POST",

                headers: {
                    "Content-Type": "application/json"
                },

                body: JSON.stringify({

                    userId: userId,

                    title: "Student Task Tracker 💜",

                    body: "Your notification system is working!"
                })
            }
        );

        const result = await response.json();

        if (!response.ok) {
            throw new Error(result.error || "Notification failed");
        }

        console.log("Notification result:", result);

        alert("Test notification sent!");

    } catch (error) {

        console.error(error);

        alert("Notification error: " + error.message);
    }
};


// ======================================
// 15. BUTTON EVENTS
// ======================================

document.addEventListener("DOMContentLoaded", () => {

    document.getElementById("signupBtn")
        ?.addEventListener("click", signUp);

    document.getElementById("loginBtn")
        ?.addEventListener("click", signIn);

    document.getElementById("logoutBtn")
        ?.addEventListener("click", signOut);

    document.getElementById("addTaskButton")
        ?.addEventListener("click", addTask);

    document.getElementById("notificationButton")
        ?.addEventListener("click", window.enablePushNotifications);

    document.getElementById("taskFilter")
        ?.addEventListener("change", displayTasks);

    document.getElementById("searchInput")
        ?.addEventListener("input", displayTasks);

    checkLogin();

    supabaseClient.auth.onAuthStateChange((event) => {

        if (event === "SIGNED_IN" || event === "SIGNED_OUT") {
            checkLogin();
        }
    });

});


// ======================================
// 16. GLOBAL FUNCTIONS
// ======================================

window.signUp = signUp;
window.signIn = signIn;
window.signOut = signOut;
