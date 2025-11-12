// app/index.js - FINAL CONSOLIDATED CODE

// ⭐️ FIX: Polyfill Buffer for react-native-ble-plx ⭐️
import { Buffer } from 'buffer';
global.Buffer = Buffer;

import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  ScrollView,
  Button,
  StyleSheet,
  Platform,
  PermissionsAndroid,
  ActivityIndicator,
  TextInput // Ensure TextInput is imported here
} from 'react-native';
import { BleManager } from 'react-native-ble-plx';
import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import { db, serverTimestamp } from '../firebase'; 
import { collection, addDoc } from 'firebase/firestore';

// --- Global Data Buffer and Config ---
const UART_SERVICE_UUID = '6E400001-B5A3-F393-E0A9-E50E24DCCA9E';
const UART_TX_CHAR_UUID  = '6E400003-B5A3-F393-E0A9-E50E24DCCA9E';
const UART_RX_CHAR_UUID = '6E400002-B5A3-F393-E0A9-E50E24DCCA9E';
const DEVICE_NAME_PREFIX = 'XIAO_GeoFence';

// --- Helper Functions (Outside Component) ---

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

async function triggerLocalBreachAlert(locationData) {
  const { status } = await Notifications.requestPermissionsAsync();
  if (status !== 'granted') {
    console.warn("Notification permissions not granted for local alerts.");
    return;
  }
  await Notifications.scheduleNotificationAsync({
    content: {
      title: "🚨 URGENT: GEO-FENCE BREACH",
      body: `Patient is outside the safe zone! Lat: ${locationData.lat?.toFixed(4)}`,
      sound: 'default',
      data: { type: 'LOCAL_BREACH', lat: locationData.lat, lon: locationData.lon },
    },
    trigger: null,
  });
  console.log("Local breach alert sent.");
}

// FIX: Helper for deep brace matching (required by robust parsing)
const findMatchingBraceIndex = (str, startIdx = 0) => {
    let depth = 0;
    for (let i = startIdx; i < str.length; i++) {
        if (str[i] === '{') depth++;
        else if (str[i] === '}') {
            depth--;
            if (depth === 0) return i;
        }
    }
    return -1;
};

// Helper for forgiving JSON parsing (required by robust parsing)
const safeJsonParse = (text) => {
    try {
        return JSON.parse(text);
    } catch (err) {
        // Simple fallback to clean up common BLE transmission errors
        try {
            let maybe = text.replace(/(['"])?([a-zA-Z0-9_]+)(['"])?:/g, '"$2":');
            maybe = maybe.replace(/: '([^']*)'/g, ': "$1"');
            return JSON.parse(maybe);
        } catch (err2) {
            throw new Error(`First parse: ${err.message}; Fallback: ${err2.message}`);
        }
    }
};

// --- Main Component ---
export default function HomeScreen() {
    const [log, setLog] = useState([]);
    const [isConnected, setIsConnected] = useState(false);
    const [isScanning, setIsScanning] = useState(false);
    const [currentLocation, setCurrentLocation] = useState({});
    
    // Phase 2.1 State for configuration UI
    const [fenceConfig, setFenceConfig] = useState({
        lat: '12.878764', 
        lon: '77.542529',
        radius: '50', 
    });
    const [isSavingFence, setIsSavingFence] = useState(false);
    
    const managerRef = useRef(null);
    const connectedDeviceRef = useRef(null);
    const recvBufferRef = useRef(''); // Buffer for fragmented BLE data
    const rawCounterRef = useRef(0);
    const PATIENT_ID = 'patient001';

    const logMessage = (msg) => {
        const entry = `[${new Date().toLocaleTimeString()}] ${msg}`;
        setLog(prev => [entry, ...prev.slice(0, 49)]);
    };

    const getBleManager = () => {
        if (!managerRef.current) {
            managerRef.current = new BleManager();
            logMessage('BLE Manager initialized.');
        }
        return managerRef.current;
    };

    const logLocationToFirebase = async (data) => {
        try {
            if (db && addDoc) {
                await addDoc(collection(db, "patientLocations", PATIENT_ID, "logs"), {
                    ...data,
                    timestamp: serverTimestamp(),
                    deviceId: connectedDeviceRef.current?.id || 'unknown'
                });
            }
        } catch (e) {
            logMessage(`Firebase Logging Error: ${e?.message || e}`);
        }
    };
    
    // New: Helper to handle successful JSON processing (data display, alerts, logging)
    // app/index.js
// ...

const handleParsedJson = (json) => {
    setCurrentLocation(json);
    
    // ⭐️ FIX: Explicitly log the status of the received data ⭐️
    logMessage(`DATA RCV: Lat=${json.lat?.toFixed(4)}, Dist=${json.dist_m?.toFixed(1)}m, BREACH=${json.breach}`);

    if (json.breach === 1) {
        triggerLocalBreachAlert(json);
    }
    logLocationToFirebase(json);
};

// ...

    // --- Phase 2.1: BLE Write Logic ---

    const sendFenceCommand = async (lat, lon, radius) => {
        const manager = getBleManager();
        const device = connectedDeviceRef.current;
        if (!device || !isConnected) {
            logMessage("ERROR: Not connected to wearable.");
            return false;
        }
        
        const command = `FENCE ${lat} ${lon} ${radius}\n`; 
        
        try {
            const base64Command = Buffer.from(command, 'utf8').toString('base64');
            logMessage(`Sending command: ${command.trim()}`);

            await device.writeCharacteristicWithResponseForService(
                UART_SERVICE_UUID,
                UART_RX_CHAR_UUID,
                base64Command
            );
            logMessage(`Fence command sent successfully.`);
            return true;
        } catch (e) {
            logMessage(`ERROR sending fence command: ${e.message}`);
            return false;
        }
    };

    const handleSaveFence = async () => {
        setIsSavingFence(true);
        const { lat, lon, radius } = fenceConfig;
        
        if (!lat || !lon || !radius || isNaN(parseFloat(lat)) || isNaN(parseFloat(lon)) || isNaN(parseFloat(radius))) {
            logMessage("ERROR: Invalid input for fence configuration.");
            setIsSavingFence(false);
            return;
        }
        
        const success = await sendFenceCommand(lat, lon, radius);
        
        if (success) {
            // Phase 2.1: Save to Firestore for persistence
            await addDoc(collection(db, "geofences"), {
                lat: parseFloat(lat),
                lon: parseFloat(lon),
                radius_m: parseFloat(radius),
                patientId: PATIENT_ID,
                createdAt: serverTimestamp(),
                isActive: true
            });
            logMessage("Fence saved to Firestore.");
        }
        
        setIsSavingFence(false);
    };
    
    // --- Phase 1.3/1.4: Connection and Data Handling ---

    const requestPermissions = async () => {
        if (Platform.OS === 'android') {
            const granted = await PermissionsAndroid.requestMultiple([
                PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN,
                PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT,
                PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
            ]);
            const allGranted = Object.values(granted).every(status => status === PermissionsAndroid.RESULTS.GRANTED);
            if (!allGranted) {
                logMessage('BLE/Location permissions denied. Cannot scan.');
                return false;
            }
        }
        await Location.requestForegroundPermissionsAsync();
        return true;
    };

    const connectAndSubscribe = async (device) => {
        const manager = getBleManager();
        try {
            logMessage(`Connecting to ${device.id}...`);
            const connectedDevice = await device.connect();
            await connectedDevice.discoverAllServicesAndCharacteristics();
            logMessage(`Connected to ${connectedDevice.name || connectedDevice.id}.`);
            connectedDeviceRef.current = connectedDevice;
            setIsConnected(true);
            
            recvBufferRef.current = '';
            rawCounterRef.current = 0;

            connectedDevice.monitorCharacteristicForService(
                UART_SERVICE_UUID,
                UART_TX_CHAR_UUID,
                (error, characteristic) => {
                    if (error) {
                        logMessage(`Subscription Error: ${error.message}`);
                        setIsConnected(false);
                        return;
                    }
                    
                    if (characteristic.value) {
                        try {
                            rawCounterRef.current += 1;
                            const chunk = Buffer.from(characteristic.value, 'base64').toString('utf8');
                            const cleaned = chunk.replace(/[^\x09\x0A\x0D\x20-\x7E]/g, ''); // Clean non-printable chars

                            // Append and process buffer aggressively
                            recvBufferRef.current += cleaned;
                            let buffer = recvBufferRef.current;
                            let parsedAny = false;

                            // Loop to handle multiple packets in the buffer
                            while(true) {
                                let startIdx = buffer.indexOf('{');
                                if (startIdx === -1) break; 
                                
                                let endIdx = findMatchingBraceIndex(buffer, startIdx); 
                                if (endIdx === -1) break; 
                                
                                const jsonString = buffer.substring(startIdx, endIdx + 1).trim();
                                
                                try {
                                    const json = safeJsonParse(jsonString);
                                    handleParsedJson(json);
                                    parsedAny = true;
                                    logMessage(`Parsed JSON: ${JSON.stringify(json)}`);
                                } catch (e) {
                                    logMessage(`JSON Parse Error: ${e.message} for chunk: ${jsonString.slice(0, 50)}...`);
                                }
                                
                                buffer = buffer.substring(endIdx + 1).trim();
                            }
                            
                            recvBufferRef.current = buffer; // Save leftover
                            
                            // Log non-JSON data once per chunk
                            if (!parsedAny && cleaned.indexOf('{') === -1) {
                                logMessage(`Ignoring non-JSON data: ${cleaned.replace(/\n/g,'\\n')}`);
                            }
                            
                        } catch (ex) {
                            logMessage(`Unexpected processing error: ${ex.message}`);
                        }
                    }
                },
                'locationListener'
            );
        } catch (e) {
            logMessage(`Connection/Subscription failed: ${e.message}`);
            setIsConnected(false);
        }
    };

    const scanAndConnect = async () => {
    const manager = getBleManager();
    if (isScanning) return;
    const permissionsGranted = await requestPermissions();
    if (!permissionsGranted) return;

    logMessage('Starting BLE scan...');
    setIsScanning(true);
    manager.stopDeviceScan(); 

    manager.startDeviceScan(
      [UART_SERVICE_UUID], // <--- FIX: This filter is critical for Android discovery
      null,
      async (error, device) => {
        if (error) {
          logMessage(`Scan Error: ${error.message}`);
          manager.stopDeviceScan();
          setIsScanning(false);
          return;
        }

        if (device.name && device.name.startsWith(DEVICE_NAME_PREFIX)) {
          logMessage(`Found device: ${device.name}. Stopping scan.`);
          manager.stopDeviceScan();
          setIsScanning(false);
          await connectAndSubscribe(device);
        }
      }
    );
};

    const disconnectDevice = () => {
        const manager = getBleManager();
        if (connectedDeviceRef.current) {
            try {
                manager.cancelDeviceConnection(connectedDeviceRef.current.id);
            } catch (e) {}
            setIsConnected(false);
            logMessage('Device disconnected manually.');
            connectedDeviceRef.current = null;
            recvBufferRef.current = '';
        }
    };

    // --- Lifecycle and Cleanup ---

    useEffect(() => {
        getBleManager();

        return () => {
            const manager = getBleManager();
            if (connectedDeviceRef.current) {
                try {
                    manager.cancelDeviceConnection(connectedDeviceRef.current.id);
                } catch (e) {}
            }
        };
    }, []);

    // --- UI ---
    return (
        <View style={styles.container}>
            <Text style={styles.title}>Dementia Patient Tracker</Text>

            <View style={styles.statusBox}>
                <Text style={styles.statusText}>Status: {isConnected ? 'Connected' : isScanning ? 'Scanning...' : 'Disconnected'}</Text>
                <Text style={styles.statusText}>Device: {connectedDeviceRef.current?.name || 'N/A'}</Text>
                <Button
                    title={isConnected ? 'Disconnect' : (isScanning ? 'Scanning...' : 'Scan & Connect')}
                    onPress={isConnected ? disconnectDevice : scanAndConnect}
                    color={isConnected ? 'red' : 'green'}
                    disabled={isScanning}
                />
                {/* <Button 
                    title={isSavingFence ? "Sending..." : "Save & Apply to Wearable"}
                    onPress={handleSaveFence}
                    disabled={isSavingFence || !isConnected}
                    color="#007bff"
                /> */}
                {isScanning && <ActivityIndicator size="small" color="#007bff" style={{ marginTop: 10 }} />}
            </View>

            {/* --- LIVE DATA DISPLAY --- */}
            <View style={styles.dataBox}>
                <Text style={styles.dataTitle}>LIVE LOCATION DATA</Text>
                {Object.keys(currentLocation).length > 0 ? (
                    <>
                        <Text style={styles.dataText}>Latitude: **{currentLocation.lat?.toFixed(6) || 'N/A'}**</Text>
                        <Text style={styles.dataText}>Longitude: **{currentLocation.lon?.toFixed(6) || 'N/A'}**</Text>
                        <Text style={styles.dataText}>Distance to Fence: **{currentLocation.dist_m?.toFixed(1) || '0.0'} m**</Text>
                        <Text style={styles.dataText}>Breach Status: **{currentLocation.breach === 1 ? 'ACTIVE! 🚨' : 'Safe'}**</Text>
                    </>
                ) : (
                    <Text style={styles.dataText}>Awaiting location data...</Text>
                )}
            </View>

            {/* --- ADD THIS TEMPORARY BUTTON --- */}
            <View style={{ marginVertical: 10 }} />
            <Button 
                title="TEST NOTIFICATION"
                onPress={() => triggerLocalBreachAlert({lat: 0, lon: 0})} // Use existing alert logic
                color="#ffa500" // Orange for easy spotting
            />

            {!isConnected && <Text style={styles.warning}>Connect wearable to save fence.</Text>}

            {/* --- GEOFENCE CONFIGURATION (Phase 2.1) --- */}
            <View style={styles.configBox}>
                <Text style={styles.configTitle}>SET SAFE ZONE</Text>

                {/* LATITUDE INPUT */}
                <Text style={styles.label}>Center Latitude:</Text>
                <TextInput
                    style={styles.input}
                    onChangeText={(lat) => setFenceConfig(prev => ({ ...prev, lat }))}
                    value={fenceConfig.lat}
                    keyboardType="numeric"
                    placeholder="e.g., 40.7128"
                />

                {/* LONGITUDE INPUT */}
                <Text style={styles.label}>Center Longitude:</Text>
                <TextInput
                    style={styles.input}
                    onChangeText={(lon) => setFenceConfig(prev => ({ ...prev, lon }))}
                    value={fenceConfig.lon}
                    keyboardType="numeric"
                    placeholder="e.g., -74.0060"
                />

                {/* RADIUS INPUT */}
                <Text style={styles.label}>Radius (meters):</Text>
                <TextInput
                    style={styles.input}
                    onChangeText={(radius) => setFenceConfig(prev => ({ ...prev, radius }))}
                    value={fenceConfig.radius}
                    keyboardType="numeric"
                    placeholder="e.g., 50"
                />

                {/* SAVE BUTTON */}
                <Button
                    title={isSavingFence ? "Sending..." : "Save & Apply to Wearable"}
                    onPress={handleSaveFence}
                    disabled={isSavingFence || !isConnected}
                    color="#007bff"
                />
                {!isConnected && <Text style={styles.warning}>Connect wearable to save fence.</Text>}
            </View>

            <Text style={styles.logTitle}>BLE Log:</Text>
            <ScrollView style={styles.logContainer}>
                {log.map((entry, idx) => (
                    <Text key={idx} style={styles.logText}>{entry}</Text>
                ))}
            </ScrollView>
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, padding: 20, paddingTop: 60, backgroundColor: '#f0f0f0' },
    title: { fontSize: 24, fontWeight: 'bold', marginBottom: 20, color: '#333' },
    statusBox: { backgroundColor: '#fff', padding: 15, borderRadius: 8, marginBottom: 15, borderWidth: 1, borderColor: '#ccc' },
    statusText: { fontSize: 16, marginBottom: 10 },
    dataBox: { backgroundColor: '#e9f7ef', padding: 15, borderRadius: 8, marginBottom: 15 },
    dataTitle: { fontSize: 18, fontWeight: 'bold', marginBottom: 10, color: '#007bff' },
    dataText: { fontSize: 16, marginBottom: 5 },
    logTitle: { fontSize: 16, fontWeight: 'bold', marginTop: 10, marginBottom: 5, color: '#555' },
    logContainer: { flex: 1, backgroundColor: '#333', borderRadius: 4, padding: 10 },
    logText: { color: '#00ff00', fontSize: 12, borderBottomWidth: 1, borderBottomColor: '#444' },
    configBox: { 
        backgroundColor: '#fff', 
        padding: 15, 
        borderRadius: 8, 
        marginBottom: 15, 
        borderWidth: 1, 
        borderColor: '#007bff30' 
    },
    configTitle: { 
        fontSize: 18, 
        fontWeight: 'bold', 
        marginBottom: 10, 
        color: '#007bff' 
    },
    label: { 
        fontSize: 14, 
        marginTop: 8, 
        marginBottom: 4, 
        fontWeight: '500' 
    },
    input: {
        height: 40,
        borderColor: '#ccc',
        borderWidth: 1,
        borderRadius: 4,
        paddingHorizontal: 10,
        marginBottom: 10,
        backgroundColor: '#f9f9f9',
    },
    warning: {
        color: 'red',
        marginTop: 5,
        fontSize: 12,
        textAlign: 'center'
    },
});