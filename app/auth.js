// app/auth.js
import React, { useState } from 'react';
import { View, Text, TextInput, Button, StyleSheet, ActivityIndicator, Alert } from 'react-native';
import { getAuth, createUserWithEmailAndPassword, signInWithEmailAndPassword } from 'firebase/auth';
import { app, auth } from '../firebase'; // Assuming firebase.js exports 'auth'

export default function AuthScreen() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isSigningUp, setIsSigningUp] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  const handleAuth = async (isSignUp) => {
    if (!email || !password) {
      Alert.alert("Error", "Please enter both email and password.");
      return;
    }

    setIsLoading(true);
    
    try {
      if (isSignUp) {
        // Sign Up Flow
        await createUserWithEmailAndPassword(auth, email, password);
        Alert.alert("Success", "Account created and logged in!");
      } else {
        // Login Flow
        await signInWithEmailAndPassword(auth, email, password);
        // Alert is unnecessary, user is automatically redirected by the layout
      }
    } catch (error) {
      const errorMessage = error.message.replace("Firebase: ", "").split(" (")[0];
      Alert.alert("Authentication Failed", errorMessage);
    } finally {
      setIsLoading(false);
    }
  };

  if (isLoading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#007bff" />
        <Text style={{ marginTop: 10 }}>{isSigningUp ? 'Creating account...' : 'Logging in...'}</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Caregiver Login</Text>
      <TextInput
        style={styles.input}
        placeholder="Email"
        value={email}
        onChangeText={setEmail}
        keyboardType="email-address"
        autoCapitalize="none"
      />
      <TextInput
        style={styles.input}
        placeholder="Password"
        value={password}
        onChangeText={setPassword}
        secureTextEntry
      />

      <View style={styles.buttonContainer}>
        <Button 
          title="Login" 
          onPress={() => handleAuth(false)} 
          color="#007bff" 
        />
        <View style={{ marginVertical: 10 }} />
        <Button 
          title="Sign Up" 
          onPress={() => { setIsSigningUp(true); handleAuth(true); }} 
          color="#28a745" 
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  container: {
    flex: 1,
    padding: 30,
    justifyContent: 'center',
    backgroundColor: '#f8f9fa',
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    marginBottom: 30,
    textAlign: 'center',
    color: '#343a40',
  },
  input: {
    height: 50,
    backgroundColor: '#fff',
    borderColor: '#ced4da',
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 15,
    marginBottom: 15,
    fontSize: 16,
  },
  buttonContainer: {
    marginTop: 20,
  },
});