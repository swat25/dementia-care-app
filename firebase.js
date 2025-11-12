// firebase.js
import { initializeApp } from 'firebase/app';
import { getFirestore, serverTimestamp } from 'firebase/firestore';
import { getAuth } from 'firebase/auth'; 

// ⚠️ PASTE YOUR ACTUAL FIREBASE CONFIG HERE ⚠️
const firebaseConfig = {
  apiKey: "AIzaSyA1MbkavJvXvnirUC2gxh0DwYF30G-a2IQ",
  authDomain: "wayhome-b21b4.firebaseapp.com",
  projectId: "wayhome-b21b4",
  storageBucket: "wayhome-b21b4.firebasestorage.app",
  messagingSenderId: "2909671162",
  appId: "1:2909671162:web:a526b9aa73d6decbdc0343",
  measurementId: "G-WLY2G8TCB9"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);

// Initialize services
const db = getFirestore(app);
const auth = getAuth(app);

// Export db and serverTimestamp for use in App.js
export { db, auth, serverTimestamp };