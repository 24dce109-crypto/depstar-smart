/* =========================================================
   DEPSTAR SMART AVAILABILITY APP
   SUPABASE INTEGRATED JAVASCRIPT
   ========================================================= */

document.addEventListener("DOMContentLoaded", function () {
    console.log("Depstar Smart Availability App Loaded");
    initializeDate();
    
    // Check if we are on a dashboard page, wait for auth to render
    document.addEventListener('authReady', (e) => {
        const profile = e.detail.profile;
        if (profile) {
            setupRealtimeSubscriptions();
            
            if (window.location.pathname.includes('admin.html')) {
                renderAdminDashboard();
            } else if (window.location.pathname.includes('faculty.html')) {
                renderFacultyDashboard();
            } else if (window.location.pathname.includes('student.html')) {
                renderStudentDashboard();
            }
        }
    });
});

/* =========================================================
   2. DISPLAY CURRENT DATE
   ========================================================= */

function initializeDate() {
    const dateBox = document.querySelector(".date-box");
    if (!dateBox) return;

    const today = new Date();
    const options = { day: "2-digit", month: "short", year: "numeric" };
    dateBox.innerHTML = "📅 " + today.toLocaleDateString("en-IN", options);
}

/* =========================================================
   REALTIME SUBSCRIPTIONS
   ========================================================= */
let realtimeChannels = [];

function setupRealtimeSubscriptions() {
    // Clean up existing channels if any
    realtimeChannels.forEach(channel => supabaseClient.removeChannel(channel));
    realtimeChannels = [];
    
    const isStudent = window.location.pathname.includes('student.html');
    const isAdmin = window.location.pathname.includes('admin.html');
    const isFaculty = window.location.pathname.includes('faculty.html');

    // 1. Rooms Channel
    const roomsChannel = supabaseClient.channel('public:rooms')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'rooms' }, payload => {
            console.log('Room changed!', payload);
            if (isAdmin) loadAdminRooms();
            if (isStudent) loadStudentRooms(document.querySelector('.filter-grid select:nth-of-type(2)')?.value || 'All Locations');
            updateStats();
        })
        .subscribe();
    realtimeChannels.push(roomsChannel);

    // 2. Faculty Availability Channel
    const facultyChannel = supabaseClient.channel('public:faculty_availability')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'faculty_availability' }, payload => {
            console.log('Faculty availability changed!', payload);
            if (isStudent) loadStudentFaculty();
            updateStats();
        })
        .subscribe();
    realtimeChannels.push(facultyChannel);
        
    // 3. Announcements Channel
    const announcementsChannel = supabaseClient.channel('public:announcements')
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'announcements' }, payload => {
            console.log('New announcement!', payload);
            showToast('📢 ' + payload.new.title, payload.new.content, 'success');
            if (isStudent) loadStudentAnnouncements();
        })
        .subscribe();
    realtimeChannels.push(announcementsChannel);
        
    // 4. Messages Channel (Specific to logged in user)
    const messagesChannel = supabaseClient.channel('public:messages')
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, async payload => {
            const profile = await getUserProfile();
            if (profile && payload.new.receiver_id === profile.id) {
                console.log('New message received!', payload);
                if (isFaculty) {
                    loadFacultyMessages();
                } else if (isStudent) {
                    // loadStudentMessages() if it existed
                }
                showToast('💬 New Message', 'You have received a new message.', 'success');
            }
        })
        .subscribe();
    realtimeChannels.push(messagesChannel);
}

/* =========================================================
   TOAST NOTIFICATION SYSTEM
   ========================================================= */
function showToast(title, message, type = 'success') {
    let container = document.getElementById('toast-container');
    if (!container) {
        container = document.createElement('div');
        container.id = 'toast-container';
        document.body.appendChild(container);
    }

    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    
    toast.innerHTML = `
        <div>
            <h4>${title}</h4>
            <p>${message}</p>
        </div>
    `;

    container.appendChild(toast);

    // Remove after 4 seconds
    setTimeout(() => {
        toast.classList.add('removing');
        toast.addEventListener('animationend', () => toast.remove());
    }, 4000);
}

// Ensure getUserProfile is robust
let cachedProfile = null;
async function getUserProfile() {
    if (cachedProfile) return cachedProfile;
    const { data: { user } } = await supabaseClient.auth.getUser();
    if (!user) return null;
    const { data, error } = await supabaseClient.from('profiles').select('*').eq('id', user.id).single();
    if (error) {
        console.error("Error fetching profile:", error);
        return null;
    }
    cachedProfile = data;
    return data;
}

// Generic Modal Handling
function openModal(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) modal.classList.add('active');
}

function closeModal(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) modal.classList.remove('active');
}

/* =========================================================
   COMMON HELPERS
   ========================================================= */
async function updateStats() {
    // Basic stats update for all dashboards
    try {
        if (window.location.pathname.includes('student.html')) {
            const { data: availableRooms } = await supabaseClient.from('rooms').select('id', { count: 'exact' }).eq('status', 'available').eq('room_type', 'Classroom');
            const { data: availableLabs } = await supabaseClient.from('rooms').select('id', { count: 'exact' }).eq('status', 'available').eq('room_type', 'Computer Lab');
            const { data: freeFaculty } = await supabaseClient.from('faculty_availability').select('id', { count: 'exact' }).eq('status', 'available');
            
            const statsGrid = document.querySelector('.stats-grid');
            if (statsGrid && availableRooms) {
                statsGrid.innerHTML = `
                    <div class="stat-card">
                        <span>Available Rooms</span>
                        <strong>${availableRooms.length}</strong>
                        <small>Right now</small>
                    </div>
                    <div class="stat-card">
                        <span>Available Labs</span>
                        <strong>${availableLabs ? availableLabs.length : 0}</strong>
                        <small>Right now</small>
                    </div>
                    <div class="stat-card">
                        <span>Faculty Free</span>
                        <strong>${freeFaculty ? freeFaculty.length : 0}</strong>
                        <small>Currently</small>
                    </div>
                    <div class="stat-card">
                        <span>Notifications</span>
                        <strong>0</strong>
                        <small>Unread</small>
                    </div>
                `;
            }
        }
    } catch (e) {
        console.error("Error updating stats", e);
    }
}


/* =========================================================
   ADMIN DASHBOARD
   ========================================================= */
async function renderAdminDashboard() {
    loadAdminUsers();
    loadAdminRooms();
    loadAdminSchedules();
    loadAdminStats();
    
    // Bind Add Announcement
    const announcementSection = document.querySelector('#announcements');
    if (announcementSection) {
        const titleInput = announcementSection.querySelector('input[type="text"]');
        const textArea = announcementSection.querySelector('textarea');
        const btn = announcementSection.querySelector('.btn-primary');
        
        btn.addEventListener('click', async () => {
            const title = titleInput.value.trim();
            const content = textArea.value.trim();
            if (!title || !content) return showToast("Warning", "Title and content required", "warning");
            
            btn.disabled = true;
            btn.textContent = "Publishing...";
            
            const profile = await getUserProfile();
            const { error } = await supabaseClient.from('announcements').insert({
                title, content, created_by: profile.id, target_audience: 'all'
            });
            
            btn.disabled = false;
            btn.textContent = "Publish Announcement";
            
            if (error) showToast("Error", error.message, "error");
            else {
                showToast("Success", "Announcement published!", "success");
                titleInput.value = '';
                textArea.value = '';
            }
        });
    }
}

async function loadAdminUsers() {
    const tbody = document.querySelector('#users tbody');
    if (!tbody) return;
    
    const { data, error } = await supabaseClient.from('profiles').select('*').order('created_at', { ascending: false });
    if (error) return console.error(error);
    
    tbody.innerHTML = '';
    data.forEach(user => {
        tbody.innerHTML += `
            <tr>
                <td>${user.full_name}</td>
                <td>${user.email}</td>
                <td>${user.role}</td>
                <td><span class="pill available">Active</span></td>
                <td><button class="small-btn" onclick="alert('Edit not implemented')">Edit</button></td>
            </tr>
        `;
    });
}

async function loadAdminRooms() {
    const grid = document.querySelector('.room-grid');
    if (!grid) return;
    
    const { data, error } = await supabaseClient.from('rooms').select('*').order('room_number');
    if (error) return console.error(error);
    
    grid.innerHTML = '';
    data.forEach(room => {
        const pillClass = room.status === 'available' ? 'available' : 'busy';
        grid.innerHTML += `
            <div class="room-card" style="position: relative;">
                <button class="small-btn" style="position:absolute; top: 10px; right: 10px; padding: 2px 6px; color: var(--danger); border-color: transparent;" onclick="confirmDeleteRoom('${room.id}')" title="Delete Room">✖</button>
                <strong>${room.room_number}</strong>
                <span>${room.room_type} • ${room.building_block}</span>
                <span class="pill ${pillClass}" onclick="toggleRoomStatus('${room.id}', '${room.status}')" style="cursor: pointer; width: fit-content;" title="Click to toggle status">${room.status.charAt(0).toUpperCase() + room.status.slice(1)}</span>
            </div>
        `;
    });
}

async function submitAddRoom() {
    const btn = document.getElementById('addRoomSubmitBtn');
    btn.disabled = true;
    btn.textContent = "Adding...";
    
    const room_number = document.getElementById('addRoomNumber').value;
    const building_block = document.getElementById('addRoomBlock').value;
    const room_type = document.getElementById('addRoomType').value;
    
    const { error } = await supabaseClient.from('rooms').insert({
        room_number, building_block, room_type
    });
    
    btn.disabled = false;
    btn.textContent = "Add Room";
    
    if (error) {
        showToast("Error", error.message, "error");
    } else {
        showToast("Success", "Room added successfully.");
        document.getElementById('addRoomForm').reset();
        closeModal('addRoomModal');
        // loadAdminRooms will be called by realtime
    }
}

function confirmDeleteRoom(id) {
    document.getElementById('deleteRoomId').value = id;
    openModal('deleteRoomModal');
}

async function submitDeleteRoom() {
    const id = document.getElementById('deleteRoomId').value;
    if (!id) return;
    
    const { error } = await supabaseClient.from('rooms').delete().eq('id', id);
    if (error) {
        showToast("Error", error.message, "error");
    } else {
        showToast("Success", "Room deleted.");
        closeModal('deleteRoomModal');
    }
}

window.toggleRoomStatus = async function(roomId, currentStatus) {
    const newStatus = currentStatus === 'available' ? 'occupied' : 'available';
    const { error } = await supabaseClient.from('rooms').update({ status: newStatus }).eq('id', roomId);
    if (error) showToast("Error", error.message, "error");
};

async function loadAdminSchedules() {
    const tbody = document.querySelector('#schedule tbody');
    if (!tbody) return;
    
    const { data, error } = await supabaseClient.from('schedules')
        .select('*, faculty:profiles!schedules_faculty_id_fkey(full_name), room:rooms!schedules_room_id_fkey(room_number)');
        
    if (error) return console.error(error);
    
    tbody.innerHTML = '';
    if(data.length === 0) {
        tbody.innerHTML = `<tr><td colspan="5">No schedules found.</td></tr>`;
        return;
    }
    
    data.forEach(sched => {
        tbody.innerHTML += `
            <tr>
                <td>${sched.day_of_week}</td>
                <td>${sched.start_time.slice(0,5)} - ${sched.end_time.slice(0,5)}</td>
                <td>${sched.subject}</td>
                <td>${sched.room.room_number}</td>
                <td>${sched.faculty.full_name}</td>
            </tr>
        `;
    });
}

async function populateScheduleModal() {
    // Load faculty
    const facSelect = document.getElementById('schedFaculty');
    const { data: faculty } = await supabaseClient.from('profiles').select('id, full_name').eq('role', 'faculty');
    facSelect.innerHTML = '<option value="">Select Faculty...</option>';
    if (faculty) faculty.forEach(f => facSelect.innerHTML += `<option value="${f.id}">${f.full_name}</option>`);
    
    // Load rooms
    const roomSelect = document.getElementById('schedRoom');
    const { data: rooms } = await supabaseClient.from('rooms').select('id, room_number');
    roomSelect.innerHTML = '<option value="">Select Room...</option>';
    if (rooms) rooms.forEach(r => roomSelect.innerHTML += `<option value="${r.id}">${r.room_number}</option>`);
}

async function submitAddSchedule() {
    const btn = document.getElementById('addSchedSubmitBtn');
    btn.disabled = true;
    btn.textContent = "Checking...";
    
    const subject = document.getElementById('schedSubject').value;
    const faculty_id = document.getElementById('schedFaculty').value;
    const room_id = document.getElementById('schedRoom').value;
    const day_of_week = document.getElementById('schedDay').value;
    const start_time = document.getElementById('schedStart').value;
    const end_time = document.getElementById('schedEnd').value;
    
    // Check conflicts
    const { data: conflicts } = await supabaseClient.from('schedules').select('id')
        .eq('room_id', room_id)
        .eq('day_of_week', day_of_week)
        .lt('start_time', end_time + ':00')
        .gt('end_time', start_time + ':00');
        
    if (conflicts && conflicts.length > 0) {
        btn.disabled = false;
        btn.textContent = "Add Schedule";
        showToast("Conflict", "Room is already scheduled at this time.", "error");
        return;
    }
    
    const { error } = await supabaseClient.from('schedules').insert({
        subject, faculty_id, room_id, day_of_week, start_time, end_time
    });
    
    btn.disabled = false;
    btn.textContent = "Add Schedule";
    
    if (error) {
        showToast("Error", error.message, "error");
    } else {
        showToast("Success", "Schedule added.");
        document.getElementById('addScheduleForm').reset();
        closeModal('addScheduleModal');
        loadAdminSchedules();
    }
}

async function loadAdminStats() {
    const statsGrid = document.querySelector('.stats-grid');
    if (!statsGrid) return;
    
    const { count: studentCount } = await supabaseClient.from('profiles').select('*', { count: 'exact', head: true }).eq('role', 'student');
    const { count: facultyCount } = await supabaseClient.from('profiles').select('*', { count: 'exact', head: true }).eq('role', 'faculty');
    const { count: roomCount } = await supabaseClient.from('rooms').select('*', { count: 'exact', head: true });
    const { count: labCount } = await supabaseClient.from('rooms').select('*', { count: 'exact', head: true }).eq('room_type', 'Computer Lab');

    statsGrid.innerHTML = `
        <div class="stat-card"><span>Total Students</span><strong>${studentCount || 0}</strong><small>Registered</small></div>
        <div class="stat-card"><span>Faculty</span><strong>${facultyCount || 0}</strong><small>Registered</small></div>
        <div class="stat-card"><span>Rooms</span><strong>${roomCount || 0}</strong><small>Managed</small></div>
        <div class="stat-card"><span>Labs</span><strong>${labCount || 0}</strong><small>Managed</small></div>
    `;
}


/* =========================================================
   FACULTY DASHBOARD
   ========================================================= */
async function renderFacultyDashboard() {
    loadFacultyAvailability();
    loadFacultySchedules();
    loadFacultyMessages();
    updateStats(); // Add stats update for faculty if needed
}

async function loadFacultyAvailability() {
    const profile = await getUserProfile();
    const { data, error } = await supabaseClient.from('faculty_availability').select('status').eq('faculty_id', profile.id).single();
    if (data) {
        const input = document.querySelector(`input[name="status"][value="${data.status}"]`);
        if (input) input.checked = true;
    }
}

window.updateFacultyStatus = async function(status) {
    const profile = await getUserProfile();
    const { error } = await supabaseClient.from('faculty_availability')
        .update({ status: status })
        .eq('faculty_id', profile.id);
        
    if (error) {
        showToast("Error", error.message, "error");
    } else {
        showToast("Success", "Availability status updated.", "success");
    }
};

async function loadFacultySchedules() {
    const tbody = document.getElementById('facultyScheduleTbody');
    if (!tbody) return;
    
    const profile = await getUserProfile();
    
    // In a real app, you'd filter by today's day_of_week. For now, fetch all.
    const { data, error } = await supabaseClient.from('schedules')
        .select('*, room:rooms!schedules_room_id_fkey(room_number)')
        .eq('faculty_id', profile.id)
        .order('start_time');
        
    if (error) return console.error(error);
    
    tbody.innerHTML = '';
    if (data.length === 0) {
        tbody.innerHTML = `<tr><td colspan="4">No scheduled classes found.</td></tr>`;
        return;
    }
    
    data.forEach(sched => {
        tbody.innerHTML += `
            <tr>
                <td>${sched.start_time.slice(0,5)} - ${sched.end_time.slice(0,5)}</td>
                <td>${sched.subject}</td>
                <td>${sched.room.room_number}</td>
                <td><span class="pill busy">Scheduled</span></td>
            </tr>
        `;
    });
}

async function loadFacultyMessages() {
    const container = document.getElementById('facultyMessagesContainer');
    if (!container) return;
    
    const profile = await getUserProfile();
    const { data, error } = await supabaseClient.from('messages')
        .select('*, sender:profiles!messages_sender_id_fkey(full_name)')
        .eq('receiver_id', profile.id)
        .order('created_at', { ascending: false });
        
    if (error) return console.error(error);
    
    container.innerHTML = '';
    
    if (data.length === 0) {
        container.innerHTML = `<p class="muted">No messages.</p>`;
    } else {
        data.forEach(msg => {
            container.innerHTML += `
                <div class="message-card">
                    <strong>${msg.sender.full_name}</strong>
                    <p>${msg.message}</p>
                    <div style="display: flex; justify-content: space-between; align-items: center;">
                        <small style="color: var(--muted);">${new Date(msg.created_at).toLocaleString()}</small>
                        <button class="small-btn" onclick="openReplyModal('${msg.sender_id}', '${msg.sender.full_name}')">Reply</button>
                    </div>
                </div>
            `;
        });
    }
}

window.openReplyModal = function(studentId, studentName) {
    document.getElementById('replyToStudentName').textContent = `Replying to ${studentName}`;
    document.getElementById('replyStudentId').value = studentId;
    openModal('replyMessageModal');
};

window.submitReplyMessage = async function() {
    const btn = document.getElementById('replyMessageSubmitBtn');
    btn.disabled = true;
    
    const receiver_id = document.getElementById('replyStudentId').value;
    const message = document.getElementById('replyMessageContent').value;
    const profile = await getUserProfile();
    
    const { error } = await supabaseClient.from('messages').insert({
        sender_id: profile.id,
        receiver_id: receiver_id,
        message: message
    });
    
    btn.disabled = false;
    
    if (error) {
        showToast("Error", error.message, "error");
    } else {
        showToast("Success", "Reply sent.");
        document.getElementById('replyMessageForm').reset();
        closeModal('replyMessageModal');
    }
};

window.submitFacultyAnnouncement = async function(btn) {
    const titleInput = document.getElementById('facultyAnnounceTitle');
    const contentInput = document.getElementById('facultyAnnounceContent');
    
    const title = titleInput.value.trim();
    const content = contentInput.value.trim();
    
    if (!title || !content) return showToast("Warning", "Title and content required", "warning");
    
    btn.disabled = true;
    btn.textContent = "Sending...";
    
    const profile = await getUserProfile();
    const { error } = await supabaseClient.from('announcements').insert({
        title, content, created_by: profile.id, target_audience: 'student'
    });
    
    btn.disabled = false;
    btn.textContent = "Notify Students";
    
    if (error) {
        showToast("Error", error.message, "error");
    } else {
        showToast("Success", "Announcement sent to students.");
        titleInput.value = '';
        contentInput.value = '';
    }
};


/* =========================================================
   STUDENT DASHBOARD
   ========================================================= */
async function renderStudentDashboard() {
    updateStats();
    loadStudentRooms();
    loadStudentFaculty();
    populateStudentMessageFaculty();
    loadStudentAnnouncements();
}

async function loadStudentRooms(filterType = "All Locations") {
    const list = document.getElementById('studentRoomList');
    if (!list) return;
    
    let query = supabaseClient.from('rooms').select('*').order('room_number');
    if (filterType !== "All Locations") {
        const dbType = filterType === 'Classrooms' ? 'Classroom' : 'Computer Lab';
        query = query.eq('room_type', dbType);
    }
    
    const { data, error } = await query;
    if (error) return console.error(error);
    
    list.innerHTML = '';
    if(data.length === 0) list.innerHTML = '<p class="muted">No rooms match criteria.</p>';
    
    data.forEach(room => {
        const pillClass = room.status === 'available' ? 'available' : 'busy';
        list.innerHTML += `
            <div class="availability-item">
                <div>
                    <strong>${room.room_number}</strong>
                    <small>${room.building_block} • ${room.room_type}</small>
                </div>
                <span class="pill ${pillClass}">${room.status.charAt(0).toUpperCase() + room.status.slice(1)}</span>
            </div>
        `;
    });
}

async function loadStudentFaculty() {
    const list = document.getElementById('studentFacultyList');
    if (!list) return;
    
    const { data, error } = await supabaseClient.from('profiles')
        .select('*, faculty_availability(status)')
        .eq('role', 'faculty');
        
    if (error) return console.error(error);
    
    list.innerHTML = '';
    data.forEach(fac => {
        const status = (fac.faculty_availability && fac.faculty_availability.length > 0) ? fac.faculty_availability[0].status : 'offline';
        let pillClass = 'busy';
        let displayStatus = status.replace('_', ' ');
        if (status === 'available') { pillClass = 'available'; displayStatus = 'Free'; }
        
        list.innerHTML += `
            <div class="faculty-row">
                <div class="avatar">${fac.full_name.substring(0,2).toUpperCase()}</div>
                <div>
                    <strong>${fac.full_name}</strong>
                    <small>${fac.email}</small>
                </div>
                <span class="pill ${pillClass}">${displayStatus.charAt(0).toUpperCase() + displayStatus.slice(1)}</span>
                <button class="small-btn" onclick="document.getElementById('studentMessageFaculty').value = '${fac.id}'; document.getElementById('studentMessageContent').focus();">Message</button>
            </div>
        `;
    });
}

async function populateStudentMessageFaculty() {
    const select = document.getElementById('studentMessageFaculty');
    if (!select) return;
    
    const { data, error } = await supabaseClient.from('profiles').select('id, full_name').eq('role', 'faculty');
    if (error) return console.error(error);
    
    select.innerHTML = '<option value="">Select Faculty...</option>';
    data.forEach(fac => {
        select.innerHTML += `<option value="${fac.id}">${fac.full_name}</option>`;
    });
}

window.submitStudentMessage = async function(btn) {
    const facultyId = document.getElementById('studentMessageFaculty').value;
    const contentInput = document.getElementById('studentMessageContent');
    const content = contentInput.value.trim();
    
    if (!facultyId) return showToast("Warning", "Please select a faculty member", "warning");
    if (!content) return showToast("Warning", "Please enter a message", "warning");
    
    btn.disabled = true;
    btn.textContent = "Sending...";
    
    const profile = await getUserProfile();
    const { error } = await supabaseClient.from('messages').insert({
        sender_id: profile.id,
        receiver_id: facultyId,
        message: content
    });
    
    btn.disabled = false;
    btn.textContent = "Send Message";
    
    if (error) {
        showToast("Error", error.message, "error");
    } else {
        showToast("Success", "Message sent to faculty.", "success");
        contentInput.value = '';
    }
};

async function loadStudentAnnouncements() {
    const container = document.getElementById('studentNotificationsContainer');
    if (!container) return;
    
    const { data, error } = await supabaseClient.from('announcements')
        .select('*')
        // Filter by target_audience = 'all' or 'student'
        .in('target_audience', ['all', 'student'])
        .order('created_at', { ascending: false })
        .limit(10);
        
    if (error) return console.error(error);
    
    container.innerHTML = '';
    if (data.length === 0) {
        container.innerHTML = '<p class="muted">No new notifications.</p>';
        return;
    }
    
    data.forEach(notice => {
        container.innerHTML += `
            <div class="notice">
                📢 <strong>${notice.title}</strong> — ${notice.content}
                <br><small style="color:var(--muted);">${new Date(notice.created_at).toLocaleString()}</small>
            </div>
        `;
    });
}
