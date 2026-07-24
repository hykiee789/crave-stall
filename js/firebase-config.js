// ============================================
// Firebase Configuration
// ============================================
// TODO: Replace the values below with your Firebase project credentials.
// Go to: Firebase Console → Project Settings → General → Your apps → Web app
// Copy the firebaseConfig object and paste it here.

const firebaseConfig = {
  apiKey: "YOUR_API_KEY",
  authDomain: "YOUR_PROJECT_ID.firebaseapp.com",
  projectId: "YOUR_PROJECT_ID",
  storageBucket: "YOUR_PROJECT_ID.appspot.com",
  messagingSenderId: "YOUR_SENDER_ID",
  appId: "YOUR_APP_ID"
};

// Initialize Firebase
firebase.initializeApp(firebaseConfig);

// Initialize Firestore
const db = firebase.firestore();
