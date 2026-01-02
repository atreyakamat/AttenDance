require('dotenv').config();
const { Pool } = require('pg');
const bcrypt = require('bcrypt');

const SALT_ROUNDS = 12;

const pool = new Pool({
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT) || 5432,
    database: process.env.DB_NAME || 'attendance',
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || 'postgres',
});

async function seed() {
    console.log('Seeding database with mock data...');

    try {
        const client = await pool.connect();

        try {
            await client.query('BEGIN');

            // Clear existing data (in correct order due to foreign keys)
            await client.query('DELETE FROM subnet_validation_logs');
            await client.query('DELETE FROM one_time_tokens');
            await client.query('DELETE FROM attendance_records');
            await client.query('DELETE FROM attendance_sessions');
            await client.query('DELETE FROM timetable_entries');
            await client.query('DELETE FROM refresh_tokens');
            await client.query('DELETE FROM students');
            await client.query('DELETE FROM teachers');
            await client.query('DELETE FROM classrooms');
            await client.query('DELETE FROM subjects');
            await client.query('DELETE FROM classes');
            await client.query('DELETE FROM users');

            // Reset sequences
            await client.query("ALTER SEQUENCE users_id_seq RESTART WITH 1");
            await client.query("ALTER SEQUENCE classes_id_seq RESTART WITH 1");
            await client.query("ALTER SEQUENCE subjects_id_seq RESTART WITH 1");
            await client.query("ALTER SEQUENCE classrooms_id_seq RESTART WITH 1");
            await client.query("ALTER SEQUENCE students_id_seq RESTART WITH 1");
            await client.query("ALTER SEQUENCE teachers_id_seq RESTART WITH 1");
            await client.query("ALTER SEQUENCE timetable_entries_id_seq RESTART WITH 1");

            console.log('Creating users...');

            // Hash passwords (all users have password: "password123")
            const passwordHash = await bcrypt.hash('password123', SALT_ROUNDS);

            // Create admin user
            await client.query(
                `INSERT INTO users (email, password_hash, role) VALUES ($1, $2, 'admin')`,
                ['admin@college.edu', passwordHash]
            );

            // Create teacher users
            const teacherEmails = [
                'prof.sharma@college.edu',
                'prof.kumar@college.edu',
                'prof.patel@college.edu'
            ];

            for (const email of teacherEmails) {
                await client.query(
                    `INSERT INTO users (email, password_hash, role) VALUES ($1, $2, 'teacher')`,
                    [email, passwordHash]
                );
            }

            // Create student users (10 students)
            const studentEmails = [];
            for (let i = 1; i <= 10; i++) {
                const email = `student${i}@college.edu`;
                studentEmails.push(email);
                await client.query(
                    `INSERT INTO users (email, password_hash, role) VALUES ($1, $2, 'student')`,
                    [email, passwordHash]
                );
            }

            console.log('Creating classes...');

            // Create classes
            await client.query(`
        INSERT INTO classes (name, year, section, department) VALUES
        ('CSE-A', 2, 'A', 'Computer Science'),
        ('CSE-B', 2, 'B', 'Computer Science')
      `);

            console.log('Creating subjects...');

            // Create subjects
            await client.query(`
        INSERT INTO subjects (name, code, credits) VALUES
        ('Data Structures', 'CS201', 4),
        ('Algorithms', 'CS202', 4),
        ('Database Systems', 'CS203', 3),
        ('Operating Systems', 'CS204', 3),
        ('Computer Networks', 'CS205', 3)
      `);

            console.log('Creating classrooms...');

            // Create classrooms with different subnets
            await client.query(`
        INSERT INTO classrooms (name, building, floor, subnet_cidr, capacity) VALUES
        ('Room 101', 'Main Building', 1, '192.168.1.0/24', 60),
        ('Room 102', 'Main Building', 1, '192.168.1.0/24', 60),
        ('Room 201', 'Main Building', 2, '192.168.2.0/24', 45),
        ('Room 202', 'Main Building', 2, '192.168.2.0/24', 45),
        ('Lab 1', 'Technology Block', 1, '192.168.10.0/24', 40),
        ('Lab 2', 'Technology Block', 1, '192.168.10.0/24', 40),
        ('Seminar Hall', 'Auditorium Block', 0, '192.168.20.0/24', 200)
      `);

            console.log('Creating teacher profiles...');

            // Create teacher profiles
            await client.query(`
        INSERT INTO teachers (user_id, employee_id, name, department) VALUES
        (2, 'EMP001', 'Dr. Anita Sharma', 'Computer Science'),
        (3, 'EMP002', 'Prof. Rajesh Kumar', 'Computer Science'),
        (4, 'EMP003', 'Dr. Meera Patel', 'Computer Science')
      `);

            console.log('Creating student profiles...');

            // Create student profiles (5 in CSE-A, 5 in CSE-B)
            const studentData = [
                { userId: 5, classId: 1, rollNumber: 'CSE2A001', name: 'Aakash Singh' },
                { userId: 6, classId: 1, rollNumber: 'CSE2A002', name: 'Priya Sharma' },
                { userId: 7, classId: 1, rollNumber: 'CSE2A003', name: 'Rahul Verma' },
                { userId: 8, classId: 1, rollNumber: 'CSE2A004', name: 'Shalini Gupta' },
                { userId: 9, classId: 1, rollNumber: 'CSE2A005', name: 'Vikram Rao' },
                { userId: 10, classId: 2, rollNumber: 'CSE2B001', name: 'Anjali Nair' },
                { userId: 11, classId: 2, rollNumber: 'CSE2B002', name: 'Deepak Joshi' },
                { userId: 12, classId: 2, rollNumber: 'CSE2B003', name: 'Kavita Menon' },
                { userId: 13, classId: 2, rollNumber: 'CSE2B004', name: 'Manish Tiwari' },
                { userId: 14, classId: 2, rollNumber: 'CSE2B005', name: 'Neha Saxena' }
            ];

            for (const student of studentData) {
                await client.query(
                    `INSERT INTO students (user_id, class_id, roll_number, name) VALUES ($1, $2, $3, $4)`,
                    [student.userId, student.classId, student.rollNumber, student.name]
                );
            }

            console.log('Creating timetable entries...');

            // Create timetable entries
            // Days: 0=Sunday, 1=Monday, 2=Tuesday, etc.
            // CSE-A schedule
            const timetableCSEA = [
                // Monday
                { classId: 1, subjectId: 1, teacherId: 1, classroomId: 1, day: 1, start: '09:00', end: '10:00' },
                { classId: 1, subjectId: 2, teacherId: 2, classroomId: 1, day: 1, start: '10:00', end: '11:00' },
                { classId: 1, subjectId: 3, teacherId: 3, classroomId: 5, day: 1, start: '14:00', end: '15:00' },
                // Tuesday
                { classId: 1, subjectId: 4, teacherId: 1, classroomId: 3, day: 2, start: '09:00', end: '10:00' },
                { classId: 1, subjectId: 1, teacherId: 1, classroomId: 3, day: 2, start: '11:00', end: '12:00' },
                // Wednesday
                { classId: 1, subjectId: 2, teacherId: 2, classroomId: 1, day: 3, start: '10:00', end: '11:00' },
                { classId: 1, subjectId: 5, teacherId: 2, classroomId: 5, day: 3, start: '14:00', end: '16:00' },
                // Thursday
                { classId: 1, subjectId: 3, teacherId: 3, classroomId: 5, day: 4, start: '09:00', end: '10:00' },
                { classId: 1, subjectId: 4, teacherId: 1, classroomId: 3, day: 4, start: '11:00', end: '12:00' },
                // Friday
                { classId: 1, subjectId: 1, teacherId: 1, classroomId: 1, day: 5, start: '09:00', end: '10:00' },
                { classId: 1, subjectId: 5, teacherId: 2, classroomId: 1, day: 5, start: '10:00', end: '11:00' },
            ];

            // CSE-B schedule
            const timetableCSEB = [
                // Monday
                { classId: 2, subjectId: 2, teacherId: 2, classroomId: 2, day: 1, start: '09:00', end: '10:00' },
                { classId: 2, subjectId: 3, teacherId: 3, classroomId: 6, day: 1, start: '11:00', end: '12:00' },
                // Tuesday
                { classId: 2, subjectId: 1, teacherId: 1, classroomId: 4, day: 2, start: '10:00', end: '11:00' },
                { classId: 2, subjectId: 4, teacherId: 1, classroomId: 4, day: 2, start: '14:00', end: '15:00' },
                // Wednesday
                { classId: 2, subjectId: 5, teacherId: 2, classroomId: 6, day: 3, start: '09:00', end: '10:00' },
                { classId: 2, subjectId: 1, teacherId: 1, classroomId: 2, day: 3, start: '11:00', end: '12:00' },
                // Thursday
                { classId: 2, subjectId: 2, teacherId: 2, classroomId: 2, day: 4, start: '10:00', end: '11:00' },
                { classId: 2, subjectId: 3, teacherId: 3, classroomId: 6, day: 4, start: '14:00', end: '15:00' },
                // Friday
                { classId: 2, subjectId: 4, teacherId: 1, classroomId: 4, day: 5, start: '09:00', end: '10:00' },
                { classId: 2, subjectId: 5, teacherId: 2, classroomId: 2, day: 5, start: '11:00', end: '12:00' },
            ];

            const allTimetable = [...timetableCSEA, ...timetableCSEB];

            for (const entry of allTimetable) {
                await client.query(
                    `INSERT INTO timetable_entries (class_id, subject_id, teacher_id, classroom_id, day_of_week, start_time, end_time)
           VALUES ($1, $2, $3, $4, $5, $6, $7)`,
                    [entry.classId, entry.subjectId, entry.teacherId, entry.classroomId, entry.day, entry.start, entry.end]
                );
            }

            await client.query('COMMIT');

            console.log('\n========================================');
            console.log('Database seeded successfully!');
            console.log('========================================');
            console.log('\nTest Accounts (password for all: password123):');
            console.log('----------------------------------------');
            console.log('Admin:   admin@college.edu');
            console.log('Teachers:');
            console.log('  - prof.sharma@college.edu (Dr. Anita Sharma)');
            console.log('  - prof.kumar@college.edu (Prof. Rajesh Kumar)');
            console.log('  - prof.patel@college.edu (Dr. Meera Patel)');
            console.log('Students (CSE-A):');
            console.log('  - student1@college.edu through student5@college.edu');
            console.log('Students (CSE-B):');
            console.log('  - student6@college.edu through student10@college.edu');
            console.log('----------------------------------------\n');

        } catch (error) {
            await client.query('ROLLBACK');
            throw error;
        } finally {
            client.release();
        }
    } catch (error) {
        console.error('Seeding failed:', error);
        process.exit(1);
    } finally {
        await pool.end();
    }
}

seed();
