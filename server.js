
require("dotenv").config();

const express = require("express");
const webpush = require("web-push");
const cors = require("cors");
const { createClient } = require("@supabase/supabase-js");

const app = express();

app.use(cors());
app.use(express.json());

const supabase = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SECRET_KEY
);

webpush.setVapidDetails(
    "mailto:student@example.com",
    process.env.PUBLIC_VAPID_KEY,
    process.env.PRIVATE_VAPID_KEY
);

const PORT = process.env.PORT || 3000;

// ======================================
// 1. HOME
// ======================================

app.get("/", (req, res) => {
    res.send("Student Task Tracker Push Server is running!");
});

// ======================================
// 2. SAVE USER SUBSCRIPTION
// ======================================

app.post("/subscribe", async (req, res) => {
    try {
        const { subscription, userId } = req.body;

        if (!subscription?.endpoint || !subscription?.keys || !userId) {
            return res.status(400).json({
                error: "Invalid subscription or user ID"
            });
        }

        const { error } = await supabase
            .from("subscriptions")
            .upsert({
                endpoint: subscription.endpoint,
                subscription: subscription,
                user_id: userId
            }, {
                onConflict: "endpoint"
            });

        if (error) throw error;

        res.status(201).json({
            message: "Device subscribed successfully"
        });

    } catch (error) {
        console.error("Subscription error:", error);

        res.status(500).json({
            error: "Could not save subscription"
        });
    }
});

// ======================================
// 3. SEND TEST NOTIFICATION
// ======================================


app.post("/send-notification", async (req, res) => {
    try {
        const { title, body, userId } = req.body;

        if (!userId) {
            return res.status(400).json({
                error: "User ID is required"
            });
        }

        const { data, error } = await supabase
            .from("subscriptions")
            .select("subscription")
            .eq("user_id", userId);

        if (error) throw error;

        if (!data || data.length === 0) {
            return res.status(404).json({
                error: "No subscriptions found"
            });
        }

        const results = await Promise.allSettled(
            data.map(row =>
                webpush.sendNotification(
                    row.subscription,
                    JSON.stringify({
                        title: title || "Student Task Tracker 💜",
                        body: body || "Testing notifications while the app is closed!"
                    })
                )
            )
        );

        res.json({
            message: "Notification test completed",
            subscriptionsFound: data.length,
            sent: results.filter(r => r.status === "fulfilled").length,
            failed: results.filter(r => r.status === "rejected").length
        });

    } catch (error) {
        console.error("Test notification error:", error);

        res.status(500).json({
            error: "Notification sending failed"
        });
    }
});


// ======================================
// 4. AUTOMATIC DUE DATE REMINDERS
// ======================================

app.post("/check-due-tasks", async (req, res) => {

    // CRON SECURITY
    if (
        !process.env.CRON_SECRET ||
        req.headers["x-cron-secret"] !== process.env.CRON_SECRET
    ) {
        return res.status(401).json({
            error: "Unauthorized"
        });
    }

    try {
        // Get today's date in Indian timezone
        const today = new Intl.DateTimeFormat("en-CA", {
            timeZone: "Asia/Kolkata",
            year: "numeric",
            month: "2-digit",
            day: "2-digit"
        }).format(new Date());

        // Find pending tasks due today
        const { data: dueTasks, error } = await supabase
            .from("tasks")
            .select("task_id, title, user_id, due_date")
            .eq("due_date", today)
            .eq("completed", false);

        if (error) throw error;

        // FIX: Declare tasksFound
        const tasksFound = dueTasks.length;

        let sent = 0;
        let failed = 0;
        let skipped = 0;

        // Process each task
        for (const task of dueTasks) {

            // Check whether reminder was already processed
            const { data: existingReminder, error: reminderError } =
                await supabase
                    .from("sent_reminders")
                    .select("id")
                    .eq("task_id", task.task_id)
                    .eq("due_date", today)
                    .maybeSingle();

            if (reminderError) throw reminderError;

            if (existingReminder) {
                skipped++;
                continue;
            }

            // Find subscriptions belonging to this user
            const { data: subscriptions, error: subError } =
                await supabase
                    .from("subscriptions")
                    .select("id, endpoint, subscription")
                    .eq("user_id", task.user_id);

            if (subError) throw subError;

            let taskSent = 0;

            // Send notification to each device
            for (const device of subscriptions) {
                try {
                    await webpush.sendNotification(
                        device.subscription,
                        JSON.stringify({
                            title: "Task Due Today! 💜",
                            body: task.title + " is due today. Don't forget!"
                        })
                    );

                    sent++;
                    taskSent++;

                } catch (pushError) {
                    console.error("Push error:", pushError);
                    failed++;
                }
            }

            // Save reminder only if at least one notification succeeded
            if (taskSent > 0) {
                const { error: saveError } = await supabase
                    .from("sent_reminders")
                    .insert({
                        task_id: task.task_id,
                        user_id: task.user_id,
                        due_date: today
                    });

                if (saveError) {
                    console.error("Reminder log error:", saveError);
                }
            }
        }

        // Small response for cron-job.org
        res.json({
            success: true,
            message: "Reminder check completed",
            tasksFound: tasksFound,
            sent: sent,
            failed: failed,
            skipped: skipped
        });

    } catch (error) {
        console.error("Due-date check error:", error);

        res.status(500).json({
            error: "Could not check due tasks"
        });
    }
});

// ======================================
// 5. START SERVER
// ======================================

app.listen(PORT, () => {
    console.log(`Push server running on port ${PORT}`);
});
