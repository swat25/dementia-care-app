// functions/index.js
const functions = require("firebase-functions");
const admin = require("firebase-admin");
// Initialize the Firebase Admin SDK to access Firestore and Messaging
admin.initializeApp(); 

const db = admin.firestore();

/**
 * Cloud Function: alertOnGeofenceBreach
 * Triggers when a new location log is created by the mobile app.
 * It checks if the log marks a 'BREACH' event.
 */
exports.alertOnGeofenceBreach = functions.firestore
    .document('patientLocations/{patientId}/logs/{logId}')
    .onCreate(async (snap, context) => {
        const newLog = snap.data();
        const patientId = context.params.patientId;

        // 1. Check for the BREACH event from the wearable (Phase 2.2 logic)
        if (newLog.event !== "BREACH") {
            console.log(`Log is not a breach event. Ignoring. Event: ${newLog.event}`);
            return null;
        }
        
        // --- A breach has occurred! ---
        console.log(`🚨 URGENT: Breach detected for Patient ID: ${patientId}.`);

        // 2. Fetch the caregiver's device token(s)
        const caregiverID = "caregiver001"; // Must match the ID used in app/index.js
        
        // Get all device tokens registered for this caregiver
        const tokensSnapshot = await db.collection('caregivers')
            .doc(caregiverID)
            .collection('deviceTokens')
            .get();

        if (tokensSnapshot.empty) {
            console.warn(`No FCM tokens found for Caregiver ID: ${caregiverID}. Alert will not be sent.`);
            return null;
        }

        const tokens = tokensSnapshot.docs.map(doc => doc.data().token);
        
        // 3. Construct the Notification Payload
        const payload = {
            notification: {
                title: "🚨 URGENT: GEO-FENCE BREACH",
                body: `Patient ${patientId} is outside the safe zone at Lat: ${newLog.lat.toFixed(4)}, Lon: ${newLog.lon.toFixed(4)}!`,
                sound: "default" // Uses default sound for urgent alerts
            },
            data: {
                // Custom data fields used by the mobile app for the Confirm/Cancel flow
                patientId: patientId,
                type: "BREACH_ALERT",
                location: JSON.stringify({ lat: newLog.lat, lon: newLog.lon }),
                breachLogId: snap.id // Reference the log document for confirmation status
            }
        };

        // 4. Send the message to all registered devices
        try {
            const response = await admin.messaging().sendToDevice(tokens, payload);
            console.log(`Successfully sent FCM message to ${tokens.length} tokens.`);
            return response;
        } catch (error) {
            console.error("Error sending FCM message:", error);
            return null;
        }
    });