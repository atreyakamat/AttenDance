/**
 * Role-based access control middleware factory
 * @param  {...string} allowedRoles - Roles that can access the route
 * @returns {Function} Express middleware
 */
const roleGuard = (...allowedRoles) => {
    return (req, res, next) => {
        if (!req.user) {
            return res.status(401).json({ error: 'Authentication required' });
        }

        if (!allowedRoles.includes(req.user.role)) {
            return res.status(403).json({ error: 'Access denied' });
        }

        next();
    };
};

// Convenience middlewares for specific roles
const studentOnly = roleGuard('student');
const teacherOnly = roleGuard('teacher');
const adminOnly = roleGuard('admin');
const teacherOrAdmin = roleGuard('teacher', 'admin');
const anyRole = roleGuard('student', 'teacher', 'admin');

module.exports = {
    roleGuard,
    studentOnly,
    teacherOnly,
    adminOnly,
    teacherOrAdmin,
    anyRole,
};
