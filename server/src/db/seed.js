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
    console.log('Seeding database with institutional data (Phase 3)...');
    console.log('='.repeat(60));

    try {
        const client = await pool.connect();

        try {
            await client.query('BEGIN');

            // Clear existing data (in correct order due to foreign keys)
            console.log('Clearing existing data...');
            const tablesToClear = [
                'attendance_corrections', 'audit_log', 'demo_sessions',
                'demo_subnet_profiles', 'subnet_validation_logs',
                'one_time_tokens',
                'attendance_records', 'attendance_sessions',
                'cancelled_sessions', 'timetable_overrides',
                'timetable_entries', 'holidays', 'refresh_tokens',
                'students', 'teachers', 'classrooms', 'subjects',
                'classes', 'semesters', 'users',
            ];
            for (const table of tablesToClear) {
                // Use SAVEPOINT so a failed DELETE doesn't poison the transaction
                await client.query(`SAVEPOINT sp_${table}`);
                try {
                    await client.query(`DELETE FROM ${table}`);
                } catch (e) {
                    await client.query(`ROLLBACK TO SAVEPOINT sp_${table}`);
                }
            }

            // Reset sequences
            const sequences = [
                'users_id_seq', 'classes_id_seq', 'subjects_id_seq', 'classrooms_id_seq',
                'students_id_seq', 'teachers_id_seq', 'timetable_entries_id_seq',
                'attendance_sessions_id_seq', 'attendance_records_id_seq', 'semesters_id_seq',
            ];
            for (const seq of sequences) {
                await client.query(`SAVEPOINT sp_seq`);
                try {
                    await client.query(`ALTER SEQUENCE ${seq} RESTART WITH 1`);
                } catch (e) {
                    await client.query(`ROLLBACK TO SAVEPOINT sp_seq`);
                }
            }

            const passwordHash = await bcrypt.hash('password123', SALT_ROUNDS);

            // ============================================
            // USERS (1 admin + 5 teachers + 20 students = 26 users)
            // ============================================
            console.log('Creating users...');

            // Admin (id=1)
            await client.query(
                `INSERT INTO users (email, password_hash, role) VALUES ($1, $2, 'admin')`,
                ['admin@college.edu', passwordHash]
            );

            // Teachers (id=2-6)
            const teachers = [
                { email: 'prof.sharma@college.edu', name: 'Dr. Anita Sharma', dept: 'Computer Science', empId: 'EMP001' },
                { email: 'prof.kumar@college.edu', name: 'Prof. Rajesh Kumar', dept: 'Computer Science', empId: 'EMP002' },
                { email: 'prof.patel@college.edu', name: 'Dr. Meera Patel', dept: 'Computer Science', empId: 'EMP003' },
                { email: 'prof.rao@college.edu', name: 'Dr. Vikram Rao', dept: 'Electronics', empId: 'EMP004' },
                { email: 'prof.nair@college.edu', name: 'Prof. Lakshmi Nair', dept: 'Electronics', empId: 'EMP005' },
            ];
            for (const t of teachers) {
                await client.query(
                    `INSERT INTO users (email, password_hash, role) VALUES ($1, $2, 'teacher')`,
                    [t.email, passwordHash]
                );
            }

            // Students (id=7-26)
            for (let i = 1; i <= 20; i++) {
                await client.query(
                    `INSERT INTO users (email, password_hash, role) VALUES ($1, $2, 'student')`,
                    [`student${i}@college.edu`, passwordHash]
                );
            }

            // ============================================
            // CLASSES (multi-department: CSE + ECE)
            // ============================================
            console.log('Creating classes...');

            await client.query(`
                INSERT INTO classes (name, year, section, department) VALUES
                ('CSE-A', 2, 'A', 'Computer Science'),
                ('CSE-B', 2, 'B', 'Computer Science'),
                ('ECE-A', 2, 'A', 'Electronics'),
                ('ECE-B', 2, 'B', 'Electronics')
            `);

            // ============================================
            // SUBJECTS (CSE + ECE)
            // ============================================
            console.log('Creating subjects...');

            await client.query(`
                INSERT INTO subjects (name, code, credits) VALUES
                ('Data Structures', 'CS201', 4),
                ('Algorithms', 'CS202', 4),
                ('Database Systems', 'CS203', 3),
                ('Operating Systems', 'CS204', 3),
                ('Computer Networks', 'CS205', 3),
                ('Digital Electronics', 'EC201', 4),
                ('Signal Processing', 'EC202', 4),
                ('Microprocessors', 'EC203', 3)
            `);

            // ============================================
            // CLASSROOMS (8 rooms across buildings)
            // ============================================
            console.log('Creating classrooms...');

            await client.query(`
                INSERT INTO classrooms (name, building, floor, capacity) VALUES
                ('Room 101', 'Main Building', 1, 60),
                ('Room 102', 'Main Building', 1, 60),
                ('Room 201', 'Main Building', 2, 45),
                ('Room 202', 'Main Building', 2, 45),
                ('CSE Lab 1', 'Technology Block', 1, 40),
                ('CSE Lab 2', 'Technology Block', 1, 40),
                ('ECE Lab 1', 'Technology Block', 2, 35),
                ('Seminar Hall', 'Auditorium Block', 0, 200)
            `);

            // ============================================
            // SEMESTERS
            // ============================================
            console.log('Creating semesters...');

            await client.query(`
                INSERT INTO semesters (name, start_date, end_date, is_active, minimum_attendance_percent)
                VALUES ('Spring 2026', '2026-01-15', '2026-05-30', true, 75)
            `);

            // ============================================
            // TEACHER PROFILES
            // ============================================
            console.log('Creating teacher profiles...');

            for (let i = 0; i < teachers.length; i++) {
                await client.query(
                    `INSERT INTO teachers (user_id, employee_id, name, department) VALUES ($1, $2, $3, $4)`,
                    [i + 2, teachers[i].empId, teachers[i].name, teachers[i].dept]
                );
            }

            // ============================================
            // STUDENT PROFILES (5 per class, 4 classes = 20)
            // ============================================
            console.log('Creating student profiles...');

            const studentProfiles = [
                // CSE-A (user_id 7-11)
                { userId: 7, classId: 1, rollNumber: 'CSE2A001', name: 'Aakash Singh' },
                { userId: 8, classId: 1, rollNumber: 'CSE2A002', name: 'Priya Sharma' },
                { userId: 9, classId: 1, rollNumber: 'CSE2A003', name: 'Rahul Verma' },
                { userId: 10, classId: 1, rollNumber: 'CSE2A004', name: 'Shalini Gupta' },
                { userId: 11, classId: 1, rollNumber: 'CSE2A005', name: 'Vikram Mehra' },
                // CSE-B (user_id 12-16)
                { userId: 12, classId: 2, rollNumber: 'CSE2B001', name: 'Anjali Nair' },
                { userId: 13, classId: 2, rollNumber: 'CSE2B002', name: 'Deepak Joshi' },
                { userId: 14, classId: 2, rollNumber: 'CSE2B003', name: 'Kavita Menon' },
                { userId: 15, classId: 2, rollNumber: 'CSE2B004', name: 'Manish Tiwari' },
                { userId: 16, classId: 2, rollNumber: 'CSE2B005', name: 'Neha Saxena' },
                // ECE-A (user_id 17-21)
                { userId: 17, classId: 3, rollNumber: 'ECE2A001', name: 'Arjun Reddy' },
                { userId: 18, classId: 3, rollNumber: 'ECE2A002', name: 'Divya Pillai' },
                { userId: 19, classId: 3, rollNumber: 'ECE2A003', name: 'Gaurav Bhat' },
                { userId: 20, classId: 3, rollNumber: 'ECE2A004', name: 'Harini Das' },
                { userId: 21, classId: 3, rollNumber: 'ECE2A005', name: 'Ishaan Mehta' },
                // ECE-B (user_id 22-26)
                { userId: 22, classId: 4, rollNumber: 'ECE2B001', name: 'Jaya Krishnan' },
                { userId: 23, classId: 4, rollNumber: 'ECE2B002', name: 'Karthik Srinivasan' },
                { userId: 24, classId: 4, rollNumber: 'ECE2B003', name: 'Lata Iyer' },
                { userId: 25, classId: 4, rollNumber: 'ECE2B004', name: 'Mohan Agarwal' },
                { userId: 26, classId: 4, rollNumber: 'ECE2B005', name: 'Nisha Chauhan' },
            ];

            for (const s of studentProfiles) {
                await client.query(
                    `INSERT INTO students (user_id, class_id, roll_number, name) VALUES ($1, $2, $3, $4)`,
                    [s.userId, s.classId, s.rollNumber, s.name]
                );
            }

            // ============================================
            // TIMETABLE (multi-department, realistic schedule)
            // ============================================
            console.log('Creating timetable entries...');

            // CSE-A (teachers: 1=Sharma, 2=Kumar, 3=Patel)
            const cseTimetable = [
                { classId: 1, subjectId: 1, teacherId: 1, classroomId: 1, day: 1, start: '09:00', end: '10:00' },
                { classId: 1, subjectId: 2, teacherId: 2, classroomId: 1, day: 1, start: '10:00', end: '11:00' },
                { classId: 1, subjectId: 3, teacherId: 3, classroomId: 5, day: 1, start: '14:00', end: '15:00' },
                { classId: 1, subjectId: 4, teacherId: 1, classroomId: 3, day: 2, start: '09:00', end: '10:00' },
                { classId: 1, subjectId: 1, teacherId: 1, classroomId: 3, day: 2, start: '11:00', end: '12:00' },
                { classId: 1, subjectId: 2, teacherId: 2, classroomId: 1, day: 3, start: '10:00', end: '11:00' },
                { classId: 1, subjectId: 5, teacherId: 2, classroomId: 5, day: 3, start: '14:00', end: '16:00' },
                { classId: 1, subjectId: 3, teacherId: 3, classroomId: 5, day: 4, start: '09:00', end: '10:00' },
                { classId: 1, subjectId: 4, teacherId: 1, classroomId: 3, day: 4, start: '11:00', end: '12:00' },
                { classId: 1, subjectId: 1, teacherId: 1, classroomId: 1, day: 5, start: '09:00', end: '10:00' },
                { classId: 1, subjectId: 5, teacherId: 2, classroomId: 1, day: 5, start: '10:00', end: '11:00' },
            ];

            // CSE-B
            const cseBTimetable = [
                { classId: 2, subjectId: 2, teacherId: 2, classroomId: 2, day: 1, start: '09:00', end: '10:00' },
                { classId: 2, subjectId: 3, teacherId: 3, classroomId: 6, day: 1, start: '11:00', end: '12:00' },
                { classId: 2, subjectId: 1, teacherId: 1, classroomId: 4, day: 2, start: '10:00', end: '11:00' },
                { classId: 2, subjectId: 4, teacherId: 1, classroomId: 4, day: 2, start: '14:00', end: '15:00' },
                { classId: 2, subjectId: 5, teacherId: 2, classroomId: 6, day: 3, start: '09:00', end: '10:00' },
                { classId: 2, subjectId: 1, teacherId: 1, classroomId: 2, day: 3, start: '11:00', end: '12:00' },
                { classId: 2, subjectId: 2, teacherId: 2, classroomId: 2, day: 4, start: '10:00', end: '11:00' },
                { classId: 2, subjectId: 3, teacherId: 3, classroomId: 6, day: 4, start: '14:00', end: '15:00' },
                { classId: 2, subjectId: 4, teacherId: 1, classroomId: 4, day: 5, start: '09:00', end: '10:00' },
                { classId: 2, subjectId: 5, teacherId: 2, classroomId: 2, day: 5, start: '11:00', end: '12:00' },
            ];

            // ECE-A (teachers: 4=Rao, 5=Nair)
            const eceATimetable = [
                { classId: 3, subjectId: 6, teacherId: 4, classroomId: 3, day: 1, start: '09:00', end: '10:00' },
                { classId: 3, subjectId: 7, teacherId: 5, classroomId: 7, day: 1, start: '11:00', end: '12:00' },
                { classId: 3, subjectId: 8, teacherId: 4, classroomId: 7, day: 2, start: '09:00', end: '10:00' },
                { classId: 3, subjectId: 6, teacherId: 4, classroomId: 3, day: 2, start: '14:00', end: '15:00' },
                { classId: 3, subjectId: 7, teacherId: 5, classroomId: 7, day: 3, start: '10:00', end: '11:00' },
                { classId: 3, subjectId: 8, teacherId: 4, classroomId: 3, day: 4, start: '09:00', end: '10:00' },
                { classId: 3, subjectId: 6, teacherId: 4, classroomId: 7, day: 5, start: '11:00', end: '12:00' },
            ];

            // ECE-B
            const eceBTimetable = [
                { classId: 4, subjectId: 7, teacherId: 5, classroomId: 4, day: 1, start: '10:00', end: '11:00' },
                { classId: 4, subjectId: 8, teacherId: 4, classroomId: 4, day: 1, start: '14:00', end: '15:00' },
                { classId: 4, subjectId: 6, teacherId: 4, classroomId: 4, day: 2, start: '11:00', end: '12:00' },
                { classId: 4, subjectId: 7, teacherId: 5, classroomId: 7, day: 3, start: '09:00', end: '10:00' },
                { classId: 4, subjectId: 8, teacherId: 4, classroomId: 4, day: 4, start: '14:00', end: '15:00' },
                { classId: 4, subjectId: 6, teacherId: 4, classroomId: 7, day: 5, start: '09:00', end: '10:00' },
            ];

            const allTimetable = [...cseTimetable, ...cseBTimetable, ...eceATimetable, ...eceBTimetable];

            for (const entry of allTimetable) {
                await client.query(
                    `INSERT INTO timetable_entries (class_id, subject_id, teacher_id, classroom_id, day_of_week, start_time, end_time, semester_id, is_active)
                     VALUES ($1, $2, $3, $4, $5, $6, $7, 1, true)`,
                    [entry.classId, entry.subjectId, entry.teacherId, entry.classroomId, entry.day, entry.start, entry.end]
                );
            }

            // ============================================
            // SEED INITIAL AUDIT LOG
            // ============================================
            try {
                await client.query(`
                    INSERT INTO audit_log (action, entity_type, user_id, details)
                    VALUES ('system_seeded', 'system', 1, $1)
                `, [JSON.stringify({
                    phase: 3,
                    departments: ['Computer Science', 'Electronics'],
                    classes: 4,
                    students: 20,
                    teachers: 5,
                    subjects: 8,
                    timetableEntries: allTimetable.length,
                })]);
            } catch (e) { /* audit_log may not exist if Phase 3 migration hasn't run */ }

            await client.query('COMMIT');

            console.log('='.repeat(60));
            console.log('Database seeded successfully! (Phase 3)');
            console.log('='.repeat(60));
            console.log('\nTest Accounts (password for all: password123):');
            console.log('-'.repeat(50));
            console.log('Admin:   admin@college.edu');
            console.log('');
            console.log('CSE Teachers:');
            console.log('  - prof.sharma@college.edu  (Dr. Anita Sharma)');
            console.log('  - prof.kumar@college.edu   (Prof. Rajesh Kumar)');
            console.log('  - prof.patel@college.edu   (Dr. Meera Patel)');
            console.log('ECE Teachers:');
            console.log('  - prof.rao@college.edu     (Dr. Vikram Rao)');
            console.log('  - prof.nair@college.edu    (Prof. Lakshmi Nair)');
            console.log('');
            console.log('CSE-A Students: student1  through student5  @college.edu');
            console.log('CSE-B Students: student6  through student10 @college.edu');
            console.log('ECE-A Students: student11 through student15 @college.edu');
            console.log('ECE-B Students: student16 through student20 @college.edu');
            console.log('-'.repeat(50));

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
