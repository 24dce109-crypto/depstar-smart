// supabase-client.js
// Initialize Supabase Client using the variables from config.js
const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// Global user profile state
let currentUserProfile = null;

// Auth state listener
supabaseClient.auth.onAuthStateChange(async (event, session) => {
    if (event === 'SIGNED_IN' || event === 'INITIAL_SESSION') {
        if (session) {
            // Fetch profile for the logged in user
            const { data, error } = await supabaseClient
                .from('profiles')
                .select('*')
                .eq('id', session.user.id)
                .maybeSingle();

            if (data) {
                currentUserProfile = data;
                // Dispatch a custom event so page scripts know auth is ready
                document.dispatchEvent(new CustomEvent('authReady', { detail: { profile: data, session } }));
            } else {
                console.error("Could not load user profile.", error);
            }
        } else {
            currentUserProfile = null;
            document.dispatchEvent(new CustomEvent('authReady', { detail: { profile: null, session: null } }));
        }
    } else if (event === 'SIGNED_OUT') {
        currentUserProfile = null;
        // Redirect to login or index on sign out, unless already on those pages
        if (!window.location.pathname.endsWith('login.html') && !window.location.pathname.endsWith('index.html') && window.location.pathname !== '/') {
            window.location.href = 'index.html';
        }
    }
});

// Helper functions to be used by script.js
async function getUserProfile() {
    if (currentUserProfile) return currentUserProfile;
    
    const { data: { session } } = await supabaseClient.auth.getSession();
    if (!session) return null;
    
    const { data } = await supabaseClient
        .from('profiles')
        .select('*')
        .eq('id', session.user.id)
        .maybeSingle();
        
    currentUserProfile = data;
    return currentUserProfile;
}

// Function to enforce role-based access control on pages
async function enforceRole(requiredRole) {
    const profile = await getUserProfile();
    if (!profile) {
        window.location.href = 'login.html';
        return false;
    }
    
    if (profile.role !== requiredRole) {
        alert("Unauthorized access. Redirecting to your dashboard.");
        window.location.href = `${profile.role}.html`;
        return false;
    }
    
    // Update nav-user display name
    const navUser = document.querySelector('.nav-user');
    if (navUser) {
        const icon = profile.role === 'admin' ? '⚙️' : (profile.role === 'faculty' ? '👨‍🏫' : '🎓');
        navUser.innerHTML = `${icon} ${profile.full_name} <a href="#" id="nav-logout">Logout</a>`;
        
        document.getElementById('nav-logout').addEventListener('click', async (e) => {
            e.preventDefault();
            if(confirm("Are you sure you want to logout?")) {
                await supabaseClient.auth.signOut();
            }
        });
    }
    return true;
}
