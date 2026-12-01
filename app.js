// ตั้งค่าการเชื่อมต่อ Supabase
const SUPABASE_URL = 'https://vhrobjeoywwqfrvdjjdo.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_jGoKjLo8i8xAiZ80kDZ2yA_OijEWP7Z';

const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// สลับแท็บ Login / Register ในหน้า index.html
function switchTab(tab) {
  document.getElementById('login-form').classList.toggle('hidden', tab !== 'login');
  document.getElementById('register-form').classList.toggle('hidden', tab !== 'register');
  document.getElementById('tab-login').classList.toggle('active', tab === 'login');
  document.getElementById('tab-register').classList.toggle('active', tab === 'register');
}

// ตรวจสอบหน้าปัจจุบันและสิทธิ์การเข้าใช้งาน
document.addEventListener('DOMContentLoaded', async () => {
  const { data: { session } } = await supabaseClient.auth.getSession();
  const isCalendarPage = window.location.pathname.includes('calendar.html');

  // หากอยู่หน้า calendar แต่ยังไม่ล็อกอิน ให้เด้งกลับไปหน้า index.html
  if (isCalendarPage && !session) {
    window.location.href = 'index.html';
    return;
  }

  // หากล็อกอินแล้วแต่อยู่หน้า index.html ให้ไปหน้า calendar.html
  if (!isCalendarPage && session) {
    window.location.href = 'calendar.html';
    return;
  }

  // โหลดข้อมูลผู้ใช้และตารางกิจกรรมเมื่ออยู่หน้า calendar.html
  if (isCalendarPage && session) {
    loadUserProfileAndActivities(session.user.id);
  }
});

// 1. ระบบลงทะเบียน (Register)
const registerForm = document.getElementById('register-form');
if (registerForm) {
  registerForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const studentId = document.getElementById('reg-id').value;
    const fullName = document.getElementById('reg-name').value;
    const department = document.getElementById('reg-dept').value;
    const email = document.getElementById('reg-email').value;
    const password = document.getElementById('reg-password').value;

    const { data, error } = await supabaseClient.auth.signUp({ email, password });

    if (error) {
      alert('ลงทะเบียนไม่สำเร็จ: ' + error.message);
      return;
    }

    if (data.user) {
      const { error: profileError } = await supabaseClient.from('profiles').insert([{
        id: data.user.id,
        student_or_staff_id: studentId,
        full_name: fullName,
        department: department,
        email: email
      }]);

      if (profileError) {
        alert('บันทึกข้อมูลโปรไฟล์ไม่สำเร็จ: ' + profileError.message);
      } else {
        alert('ลงทะเบียนสำเร็จ! กรุณาเข้าสู่ระบบ');
        switchTab('login');
        registerForm.reset();
      }
    }
  });
}

// 2. ระบบเข้าสู่ระบบ (Login)
const loginForm = document.getElementById('login-form');
if (loginForm) {
  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('login-email').value;
    const password = document.getElementById('login-password').value;

    const { error } = await supabaseClient.auth.signInWithPassword({ email, password });

    if (error) {
      alert('เข้าสู่ระบบไม่สำเร็จ: อีเมลหรือรหัสผ่านไม่ถูกต้อง');
    } else {
      window.location.href = 'calendar.html';
    }
  });
}

// 3. โหลดข้อมูลผู้ใช้และปฏิทินกิจกรรม
let isAdmin = false;

async function loadUserProfileAndActivities(userId) {
  const { data: profile } = await supabaseClient
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .single();

  if (profile) {
    document.getElementById('user-display').textContent = `${profile.full_name} (${profile.department})`;
    if (profile.role === 'admin') {
      isAdmin = true;
      document.getElementById('admin-panel').classList.remove('hidden');
      document.getElementById('th-action').classList.remove('hidden');
    }
  }

  fetchActivities();
}

async function fetchActivities() {
  const { data: activities, error } = await supabaseClient
    .from('activities')
    .select('*')
    .order('activity_date', { ascending: true });

  const tbody = document.getElementById('activity-list');
  if (error) {
    tbody.innerHTML = `<tr><td colspan="6">เกิดข้อผิดพลาดในการดึงข้อมูล: ${error.message}</td></tr>`;
    return;
  }

  if (activities.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;">ยังไม่มีข้อมูลกิจกรรม</td></tr>`;
    return;
  }

  tbody.innerHTML = activities.map(act => {
    const badgeClass = act.status === 'เสร็จสิ้นแล้ว' ? 'badge-done' : 'badge-upcoming';
    const dateFormatted = new Date(act.activity_date).toLocaleDateString('th-TH', {
      year: 'numeric', month: 'long', day: 'numeric'
    });
    const deleteBtn = isAdmin
      ? `<td><button onclick="deleteActivity(${act.id})" style="color:red; cursor:pointer; border:none; background:none;">ลบ</button></td>`
      : '';

    return `
      <tr>
        <td>${dateFormatted}</td>
        <td><strong>${act.activity_name}</strong></td>
        <td>${act.location}</td>
        <td>${act.description || '-'}</td>
        <td><span class="badge ${badgeClass}">${act.status}</span></td>
        ${deleteBtn}
      </tr>
    `;
  }).join('');
}

// 4. เพิ่มกิจกรรม (เฉพาะ Admin)
const addActivityForm = document.getElementById('add-activity-form');
if (addActivityForm) {
  addActivityForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const newActivity = {
      activity_name: document.getElementById('act-name').value,
      activity_date: document.getElementById('act-date').value,
      location: document.getElementById('act-location').value,
      description: document.getElementById('act-desc').value,
      status: document.getElementById('act-status').value
    };

    const { error } = await supabaseClient.from('activities').insert([newActivity]);
    if (error) {
      alert('เพิ่มกิจกรรมไม่สำเร็จ: ' + error.message);
    } else {
      alert('เพิ่มกิจกรรมเรียบร้อยแล้ว');
      addActivityForm.reset();
      fetchActivities();
    }
  });
}

// 5. ลบกิจกรรม (เฉพาะ Admin)
async function deleteActivity(id) {
  if (!confirm('ยืนยันการลบกิจกรรมนี้?')) return;
  const { error } = await supabaseClient.from('activities').delete().eq('id', id);
  if (error) {
    alert('ลบไม่สำเร็จ: ' + error.message);
  } else {
    fetchActivities();
  }
}

// 6. ออกจากระบบ (Logout)
async function logout() {
  await supabaseClient.auth.signOut();
  window.location.href = 'index.html';
}