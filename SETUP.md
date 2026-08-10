# SGP1 Supabase Setup Guide

Follow these steps to fully configure and run your new Supabase-backed SGP1 application.

## 1. Create Supabase Project

1. Go to [Supabase](https://supabase.com/) and sign in.
2. Create a new project.
3. Wait for the database to provision.

## 2. Execute SQL Schema

1. Go to the **SQL Editor** in your Supabase dashboard.
2. Open the `schema.sql` file provided in this repository.
3. **Paste the contents of `schema.sql`** into the editor and click **Run**.
   *(Note: If you already ran this previously, you only need to run this command to update the announcements table: `ALTER TABLE announcements ADD COLUMN target_audience TEXT DEFAULT 'all' NOT NULL;`)*
4. If successful, you will see a "Success" message.

## 3. Configure Environment Variables

1. In Supabase, go to **Project Settings** -> **API**.
2. Copy the **Project URL** and the **anon public** key.
3. Open `config.js` in your project folder.
4. Replace the placeholder values with your actual keys:

```javascript
const SUPABASE_URL = "https://your-project.supabase.co";
const SUPABASE_ANON_KEY = "eyJhbGci...";
```

> [!WARNING]
> Never put your `service_role` secret key in `config.js`.

## 4. Enable Authentication

1. In Supabase, go to **Authentication** -> **Providers**.
2. Ensure **Email** authentication is enabled (this is default).
3. (Optional) Turn off "Confirm email" if you want to test without verifying emails locally.

## 5. Create Test Users

Because this app uses role-based redirection, you need to create users and assign them roles.

1. Go to **Authentication** -> **Users** in Supabase and click **Add User** -> **Create new user**.
2. Create three users (e.g., `admin@test.com`, `faculty@test.com`, `student@test.com`).
3. Since the trigger in `schema.sql` automatically assigns the 'student' role if no metadata is provided during signup, you will need to manually update their roles in the database for your first Admin and Faculty accounts.
4. Go to **Table Editor** -> `profiles`.
5. Edit the rows for your newly created users:
   - For the admin, change the `role` field to `admin`.
   - For the faculty, change the `role` field to `faculty`.
   - Leave the student as `student`.

## 6. Run the Application Locally

Since this is a static HTML/JS/CSS project, you can't just open the HTML files directly (due to CORS policies for ES modules or external scripts). You need a local server.

If you have VS Code:
- Use the **Live Server** extension and click "Go Live" on `index.html`.

If you have Python installed, run this in your terminal inside the `SGP1` directory:
```bash
python -m http.server 3000
```
Then visit `http://localhost:3000` in your browser.

## 7. Testing Realtime Functionality

1. Open `http://localhost:3000/login.html` in **Browser Tab 1** and log in as the **Admin**.
2. Open `http://localhost:3000/login.html` in **Browser Tab 2** (or incognito) and log in as the **Student**.
3. In the Admin dashboard (Tab 1), add a new Room or click on the "Available" / "Occupied" pill for an existing room to toggle its status.
4. Switch to the Student dashboard (Tab 2). You will see the room's status change instantly without refreshing the page!
5. Repeat this by having a Faculty member change their status to "Busy" and watching it update on the Student dashboard.
