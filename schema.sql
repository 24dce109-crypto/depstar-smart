-- Supabase Schema for Depstar Smart Availability App

-- 1. Custom Types
CREATE TYPE user_role AS ENUM ('student', 'faculty', 'admin');
CREATE TYPE room_status AS ENUM ('available', 'occupied', 'reserved', 'maintenance');
CREATE TYPE faculty_status AS ENUM ('available', 'busy', 'in_meeting', 'away', 'offline');

-- 2. Tables

-- Profiles Table (Extends auth.users)
CREATE TABLE profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    full_name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    role user_role NOT NULL,
    department TEXT,
    avatar_url TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- Rooms Table
CREATE TABLE rooms (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    room_number TEXT NOT NULL,
    building_block TEXT NOT NULL,
    room_type TEXT NOT NULL, -- e.g., 'Classroom', 'Computer Lab'
    status room_status DEFAULT 'available'::room_status NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- Schedules Table
CREATE TABLE schedules (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    subject TEXT NOT NULL,
    faculty_id UUID REFERENCES profiles(id) ON DELETE CASCADE NOT NULL,
    room_id UUID REFERENCES rooms(id) ON DELETE CASCADE NOT NULL,
    day_of_week TEXT NOT NULL,
    start_time TIME NOT NULL,
    end_time TIME NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- Faculty Availability Table
CREATE TABLE faculty_availability (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    faculty_id UUID UNIQUE REFERENCES profiles(id) ON DELETE CASCADE NOT NULL,
    status faculty_status DEFAULT 'offline'::faculty_status NOT NULL,
    message TEXT,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- Messages Table
CREATE TABLE messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    sender_id UUID REFERENCES profiles(id) ON DELETE CASCADE NOT NULL,
    receiver_id UUID REFERENCES profiles(id) ON DELETE CASCADE NOT NULL,
    message TEXT NOT NULL,
    is_read BOOLEAN DEFAULT FALSE NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- Announcements Table
CREATE TABLE announcements (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    created_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
    title TEXT NOT NULL,
    content TEXT NOT NULL,
    target_audience TEXT DEFAULT 'all' NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- Notifications Table
CREATE TABLE notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES profiles(id) ON DELETE CASCADE NOT NULL,
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    is_read BOOLEAN DEFAULT FALSE NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 3. Row Level Security (RLS) Enable
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE schedules ENABLE ROW LEVEL SECURITY;
ALTER TABLE faculty_availability ENABLE ROW LEVEL SECURITY;
ALTER TABLE messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE announcements ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;

-- 4. RLS Helper Functions (Security Definer avoids infinite recursion)
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'admin'
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE OR REPLACE FUNCTION public.is_faculty_or_admin()
RETURNS BOOLEAN AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role IN ('admin', 'faculty')
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 5. RLS Policies

-- PROFILES
-- Anyone can read profiles (needed to see faculty names, etc)
CREATE POLICY "Profiles are viewable by everyone" ON profiles FOR SELECT USING (true);
-- Users can update their own profile
CREATE POLICY "Users can update own profile" ON profiles FOR UPDATE USING (auth.uid() = id);
-- Admins can update any profile
CREATE POLICY "Admins can manage profiles" ON profiles FOR ALL USING (
    public.is_admin()
);

-- ROOMS
-- Anyone can read rooms
CREATE POLICY "Rooms are viewable by everyone" ON rooms FOR SELECT USING (true);
-- Only admins can manage rooms
CREATE POLICY "Admins can manage rooms" ON rooms FOR ALL USING (
    public.is_admin()
);

-- SCHEDULES
-- Anyone can read schedules
CREATE POLICY "Schedules are viewable by everyone" ON schedules FOR SELECT USING (true);
-- Only admins can manage schedules
CREATE POLICY "Admins can manage schedules" ON schedules FOR ALL USING (
    public.is_admin()
);

-- FACULTY AVAILABILITY
-- Anyone can read faculty availability
CREATE POLICY "Faculty availability is viewable by everyone" ON faculty_availability FOR SELECT USING (true);
-- Faculty can update their own availability
CREATE POLICY "Faculty can update own availability" ON faculty_availability FOR UPDATE USING (auth.uid() = faculty_id);
CREATE POLICY "Faculty can insert own availability" ON faculty_availability FOR INSERT WITH CHECK (auth.uid() = faculty_id);
-- Admins can manage faculty availability
CREATE POLICY "Admins can manage faculty availability" ON faculty_availability FOR ALL USING (
    public.is_admin()
);

-- MESSAGES
-- Users can see messages they sent or received
CREATE POLICY "Users can read their own messages" ON messages FOR SELECT USING (auth.uid() = sender_id OR auth.uid() = receiver_id);
-- Users can send messages
CREATE POLICY "Users can send messages" ON messages FOR INSERT WITH CHECK (auth.uid() = sender_id);
-- Users can update (mark read) messages they received
CREATE POLICY "Users can update received messages" ON messages FOR UPDATE USING (auth.uid() = receiver_id);

-- ANNOUNCEMENTS
-- Anyone can read announcements
CREATE POLICY "Announcements are viewable by everyone" ON announcements FOR SELECT USING (true);
-- Admins and Faculty can create announcements
CREATE POLICY "Admins and Faculty can create announcements" ON announcements FOR INSERT WITH CHECK (
    public.is_faculty_or_admin()
);
-- Admins can update/delete announcements
CREATE POLICY "Admins can manage announcements" ON announcements FOR ALL USING (
    public.is_admin()
);

-- NOTIFICATIONS
-- Users can see their own notifications
CREATE POLICY "Users can read own notifications" ON notifications FOR SELECT USING (auth.uid() = user_id);
-- System / Triggers handle inserting notifications, but allow admins for manual notices
CREATE POLICY "Admins can send notifications" ON notifications FOR INSERT WITH CHECK (
    public.is_admin()
);
-- Users can update (mark read) own notifications
CREATE POLICY "Users can update own notifications" ON notifications FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can delete own notifications" ON notifications FOR DELETE USING (auth.uid() = user_id);

-- 5. Triggers for updated_at
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = timezone('utc'::text, now());
    RETURN NEW;
END;
$$ language 'plpgsql';

CREATE TRIGGER update_profiles_updated_at BEFORE UPDATE ON profiles FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_rooms_updated_at BEFORE UPDATE ON rooms FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_schedules_updated_at BEFORE UPDATE ON schedules FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_faculty_availability_updated_at BEFORE UPDATE ON faculty_availability FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- 6. Trigger to create profile on user signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger AS $$
DECLARE
  v_role user_role;
  v_name text;
BEGIN
  -- Safely extract name (default to 'New User' if missing)
  v_name := COALESCE(NULLIF(new.raw_user_meta_data->>'full_name', ''), 'New User');
  
  -- Safely extract and cast role (default to 'student' if missing or invalid)
  BEGIN
    v_role := COALESCE(NULLIF(new.raw_user_meta_data->>'role', ''), 'student')::user_role;
  EXCEPTION WHEN OTHERS THEN
    v_role := 'student'::user_role;
  END;

  INSERT INTO public.profiles (id, full_name, email, role)
  VALUES (new.id, v_name, COALESCE(new.email, 'no-email@example.com'), v_role);
  
  -- If role is faculty, initialize their availability
  IF v_role = 'faculty' THEN
    INSERT INTO public.faculty_availability (faculty_id, status)
    VALUES (new.id, 'offline');
  END IF;

  RETURN new;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE PROCEDURE public.handle_new_user();

-- 7. Realtime Replication setup
ALTER PUBLICATION supabase_realtime ADD TABLE rooms;
ALTER PUBLICATION supabase_realtime ADD TABLE faculty_availability;
ALTER PUBLICATION supabase_realtime ADD TABLE announcements;
ALTER PUBLICATION supabase_realtime ADD TABLE messages;
ALTER PUBLICATION supabase_realtime ADD TABLE notifications;
