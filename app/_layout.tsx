// app/_layout.tsx - CLEAN & MINIMAL CONDITIONAL ROUTING

import React, { useState, useEffect } from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { View, ActivityIndicator } from 'react-native';
import { getAuth, onAuthStateChanged} from 'firebase/auth';
import { auth } from '../firebase'; 


// --- Authentication Gate Component ---
function AuthStatusGate() {
  const [user, setUser] = useState<object | null>(null);
  const [isChecking, setIsChecking] = useState(true);

  useEffect(() => {
    // This line remains the same. The type checker now accepts a Firebase User (which is an object)
    const unsubscribe = onAuthStateChanged(auth, (user) => { 
      setUser(user);
      setIsChecking(false);
    });
    
    return () => unsubscribe();
  }, []);

  if (isChecking) {
    // Show a loading screen while checking Firebase Auth status
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
        <ActivityIndicator size="large" color="#007bff" />
      </View>
    );
  }
  
  // --- Conditional Routing ---
  
  // If the user is NOT logged in, show the Auth screen first
  if (!user) {
    return (
      <Stack>
        {/* Auth screen is the only accessible route when logged out */}
        <Stack.Screen name="auth" options={{ headerShown: false, title: "Login" }} />
        {/* Hide main app (tabs) and other secured screens */}
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} /> 
        <Stack.Screen name="index" options={{ headerShown: false }} /> 
        <Stack.Screen name="modal" options={{ presentation: 'modal', title: 'Modal' }} />
      </Stack>
    );
  }

  // If the user IS logged in, show the main Tracker app (tabs)
  return (
    <Stack>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="auth" options={{ headerShown: false }} /> 
      <Stack.Screen name="index" options={{ headerShown: false }} /> 
      <Stack.Screen name="modal" options={{ presentation: 'modal', title: 'Modal' }} />
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <>
      <AuthStatusGate />
      <StatusBar style="auto" />
    </>
  );
}