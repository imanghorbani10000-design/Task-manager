
1. User Access Levels

- Member: Can view, create, and update their own tasks.
- Manager: Can manage tasks belonging to team members.
- Admin: Has full access to manage users and all tasks.

2. Sensitive Endpoints

- POST /api/users/register
- POST /api/users/login
- GET /api/users/profile
- GET /api/tasks
- POST /api/tasks
- GET /api/tasks/:id
- PUT /api/tasks/:id
- DELETE /api/tasks/:id

3. Security Risks

1. Plain Text Password Storage
2. Weak Authentication
3. Broken Access Control
4. Insecure Direct Object Reference (IDOR)
5. Insufficient Input Validation

4. Security Solutions

1. Use bcrypt to hash passwords before storing them.
2. Implement secure JWT authentication.
3. Implement Role-Based Access Control (RBAC).
4. Verify task ownership before accessing or modifying tasks.
5. Validate and sanitize all user inputs.

5. Security Review Conclusion

The Task Manager project requires improvements in authentication, authorization, password protection, and input validation.

Implementing these security solutions will improve the confidentiality, integrity, and security of the application.

Project: Task-manager

Technology: Node.js / Express

Review Type: Security Review
