// ============================================
// Supabase & Email Automation Configuration
// ============================================

const CONFIG = {
  // Supabase Credentials
  SUPABASE_URL: "https://okfougswssghxtembuyf.supabase.co",
  SUPABASE_ANON_KEY: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im9rZm91Z3N3c3NnaHh0ZW1idXlmIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODQ3MjYwNTAsImV4cCI6MjEwMDMwMjA1MH0.dyfOkR68x7CU6gPelaivYarC6vnfiHebpwSfEQZYHoM",

  // EmailJS Credentials (Automated Gmail Delivery — No Domain Needed)
  EMAILJS_SERVICE_ID: "service_3osujl6",
  EMAILJS_TEMPLATE_ID: "template_jj9a223",
  EMAILJS_PUBLIC_KEY: "ME5gO-faSA_chiXun",

  // Resend API Backup
  RESEND_API_KEY: "re_fGj1BwPL_FSszXzQxX8AwLH8MAXotjTW5"
};

function isSupabaseConfigured() {
  return CONFIG.SUPABASE_URL && CONFIG.SUPABASE_URL !== "YOUR_SUPABASE_URL";
}

function isEmailJSConfigured() {
  return CONFIG.EMAILJS_PUBLIC_KEY && CONFIG.EMAILJS_PUBLIC_KEY !== "YOUR_EMAILJS_PUBLIC_KEY";
}

// Safely initialize Supabase Client Instance as `supabaseClient`
// (Prevents shadowing the global window.supabase library object loaded from CDN)
let supabaseClient = null;

function getSupabaseClient() {
  if (supabaseClient) return supabaseClient;

  if (isSupabaseConfigured()) {
    try {
      if (window.supabase && typeof window.supabase.createClient === 'function') {
        supabaseClient = window.supabase.createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_ANON_KEY);
        console.log('✅ Supabase client initialized successfully!');
      }
    } catch (err) {
      console.error('Supabase init error:', err);
    }
  }
  return supabaseClient;
}

// Initialize on script load
document.addEventListener('DOMContentLoaded', () => {
  getSupabaseClient();
});
