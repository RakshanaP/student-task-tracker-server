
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

app.get("/", (req, res) => {
    res.send("Student Task Tracker Push Server is running!");
});

// Save a device subscription for a specific user
app.post("/subscribe", async (req, res) => {
    try {
        const { subscription, userId } = req.body;

        if (!userId || !subscription?.endpoint || !subscription?.keys) {
            return res.status(400).json({
                error: "User ID and valid subscription are required"
            });
        }

        const { error } = await supabase
            .from("subscriptions")
            .upsert({
                endpoint: subscription.endpoint,
                subscription,
                user_id: userId
            }, {
                onConflict: "endpoint"
            });

        if (error) throw error;

        res.status(201).json({
            message: "Device subscribed successfully"
        });

    } catch (error) {
        console.error(error);
        res.status(500).json({
            error: "Could not save subscription"
        });
    }
});

// Send a notification to one user's subscribed devices
app.post("/send-notification", async (req, res) => {
    try {
        const { userId, title, body } = req.body;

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

        const results = await Promise.allSettled(
            data.map(row =>
                webpush.sendNotification(
                    row.subscription,
                    JSON.stringify({
                        title: title || "Student Task Tracker 💜",
                        body: body || "You have a task reminder!"
                    })
                )
            )
        );

        res.json({
            message: "Notifications processed",
            sent: results.filter(r => r.status === "fulfilled").length,
            failed: results.filter(r => r.status === "rejected").length
        });

    } catch (error) {
        console.error(error);
        res.status(500).json({
            error: "Notification sending failed"
        });
    }
});

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
    console.log(`Push server running on port ${PORT}`);
});
