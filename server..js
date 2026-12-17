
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

app.post("/subscribe", async (req, res) => {
    try {
        const subscription = req.body;

        if (!subscription.endpoint || !subscription.keys) {
            return res.status(400).json({
                error: "Invalid subscription"
            });
        }

        const { error } = await supabase
            .from("subscriptions")
            .upsert({
                endpoint: subscription.endpoint,
                subscription: subscription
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

const PORT = process.env.PORT || 3000;
app.post("/send-notification", async (req, res) => {
    try {
        const { title, body } = req.body;

        const { data, error } = await supabase
            .from("subscriptions")
            .select("subscription");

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
            message: "Notifications sent",
            sent: results.filter(r => r.status === "fulfilled").length,
            failed: results.filter(r => r.status === "rejected").length
        });

    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Notification sending failed" });
    }
});
app.listen(PORT, () => {
    console.log(`Push server running on port ${PORT}`);
});


