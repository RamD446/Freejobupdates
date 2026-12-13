// Import the functions you need from the SDKs you need
import { initializeApp } from "firebase/app";
import { getAnalytics } from "firebase/analytics";
import { getAuth, browserLocalPersistence, setPersistence } from "firebase/auth";
import { getDatabase } from "firebase/database";

// Your web app's Firebase configuration
// For Firebase JS SDK v7.20.0 and later, measurementId is optional
const firebaseConfig = {
  apiKey: "AIzaSyAhsMnISEGO7vqUa2BFcm2xGZAVkRDZI2g",
  authDomain: "allindiajobs-36405.firebaseapp.com",
  databaseURL: "https://allindiajobs-36405-default-rtdb.firebaseio.com",
  projectId: "allindiajobs-36405",
  storageBucket: "allindiajobs-36405.firebasestorage.app",
  messagingSenderId: "615657521468",
  appId: "1:615657521468:web:75f12dbe0ed8d3d80c5e39",
  measurementId: "G-330DGH3QHK"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
getAnalytics(app);
const auth = getAuth(app);
const db = getDatabase(app);

// Set auth persistence to local storage
setPersistence(auth, browserLocalPersistence).catch((error) => {
  console.error('Failed to set auth persistence:', error);
});

export { app, auth, db };