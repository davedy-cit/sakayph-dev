# GitHub Repository Setup Guide

## Overview
This guide walks you through creating a GitHub repository for the Sakay.ph project and pushing the local code.

---

## Step 1: Create GitHub Repository

### Option A: Via GitHub Web Interface (Recommended)

1. Go to [github.com/new](https://github.com/new)
2. Fill in the following:
   - **Repository name**: `sakayph` (or your preferred name)
   - **Description**: "Sakay.ph - Ride-hailing platform for the Philippines with Isang Biyahe, Pakyawan, Sertipikadong Manong, Bagyo Mode, SOS Bantay"
   - **Visibility**: Private (recommended for development) or Public
   - **Initialize**: Do NOT check any boxes (README, .gitignore, license) - we already have these locally
3. Click **Create repository**

### Option B: Via GitHub CLI (if available)
```bash
gh repo create sakayph --private --description "Sakay.ph - Ride-hailing platform for the Philippines"
```

---

## Step 2: Connect Local Repository to GitHub

After creating the repository on GitHub, run these commands in your local project directory:

```bash
cd "C:/Users/MCC IT Admin/Downloads/MIT/CCS670-Object-Orented Software Development/Project/ride-hailing"

# Add GitHub remote (replace YOUR_USERNAME with your GitHub username)
git remote add origin https://github.com/YOUR_USERNAME/sakayph.git

# Verify remote added
git remote -v

# Push to GitHub (main branch)
git push -u origin main
```

**Note**: If your default branch is `master` instead of `main`:
```bash
git push -u origin master
# Or rename local branch to main:
git branch -M main
git push -u origin main
```

---

## Step 3: Configure Branch Protection (Recommended)

After pushing, set up branch protection rules:

1. Go to **Settings** → **Branches** → **Add rule**
2. Branch name pattern: `main` (or `master`)
3. Enable:
   - ✅ Require a pull request before merging
   - ✅ Require approvals (1 minimum)
   - ✅ Require status checks to pass (add CI workflow)
   - ✅ Require branches to be up to date before merging
   - ✅ Require linear history
   - ✅ Include administrators
4. Click **Create**

---

## Step 4: Set Up Repository Secrets (for CI/CD)

Go to **Settings** → **Secrets and variables** → **Actions** → **New repository secret**

Add the following secrets:
| Secret Name | Description |
|-------------|-------------|
| `DJANGO_SECRET_KEY` | Production Django secret key |
| `DB_PASSWORD` | Production MySQL password |
| `GOOGLE_MAPS_API_KEY` | Google Maps API key |
| `GCASH_MERCHANT_ID` | GCash merchant ID |
| `GCASH_MERCHANT_SECRET` | GCash merchant secret |
| `MAYA_MERCHANT_ID` | Maya merchant ID |
| `MAYA_MERCHANT_SECRET` | Maya merchant secret |
| `DOCKER_HUB_USERNAME` | Docker Hub username (for container registry) |
| `DOCKER_HUB_TOKEN` | Docker Hub access token |

---

## Step 5: Verify GitHub Actions Workflow

1. Go to **Actions** tab in GitHub
2. Enable workflows if prompted
3. The CI workflow (`.github/workflows/ci.yml`) should run on push
4. Check that all jobs pass

---

## Step 6: Configure GitHub Pages (Optional - for Documentation)

If you want to host docs:
1. Go to **Settings** → **Pages**
2. Source: **Deploy from a branch**
3. Branch: `gh-pages` / `/ (root)` or `docs` folder
4. Save

---

## Step 7: Add Collaborators (Team Development)

1. Go to **Settings** → **Collaborators**
2. Click **Add people**
3. Enter GitHub usernames
4. Set appropriate permissions (Write for developers, Admin for leads)

---

## Step 8: Set Up Project Board (Optional)

1. Go to **Projects** tab
2. Click **New project**
3. Choose template: **Board** or **Roadmap**
4. Create columns: Backlog, To Do, In Progress, Review, Done
5. Link issues to project board

---

## Git Workflow Summary

### Branching Strategy
```
main (protected)
├── develop (integration branch)
├── feature/feature-name
├── bugfix/bug-description
├── hotfix/critical-fix
└── release/v1.0.0
```

### Commit Message Convention
```
feat: add new feature
fix: bug fix
docs: documentation changes
style: formatting, missing semicolons
refactor: code restructuring
test: adding tests
chore: maintenance tasks
```

Example:
```
feat(auth): add OTP verification with 6-digit code and 5-minute TTL

- Add OTP fields to User model
- Implement set_otp() and verify_otp() methods
- Create OTP verification endpoint
- Add rate limiting (3 attempts max)
```

### Pull Request Template
Create `.github/pull_request_template.md`:
```markdown
## Description
Brief description of changes

## Type of Change
- [ ] Bug fix
- [ ] New feature
- [ ] Breaking change
- [ ] Documentation update

## Testing
- [ ] Unit tests pass
- [ ] Integration tests pass
- [ ] Manual testing completed

## Checklist
- [ ] Code follows style guidelines
- [ ] Self-review completed
- [ ] Comments added for complex logic
- [ ] Documentation updated
- [ ] No console.log/debug statements
```

---

## Troubleshooting

### Issue: "remote origin already exists"
```bash
git remote remove origin
git remote add origin https://github.com/YOUR_USERNAME/sakayph.git
```

### Issue: "failed to push some refs"
```bash
# Pull first (if remote has commits)
git pull origin main --rebase
# Then push
git push -u origin main
```

### Issue: Authentication failed
- Use Personal Access Token (PAT) instead of password
- Generate at: GitHub Settings → Developer settings → Personal access tokens
- Use token as password when prompted

### Issue: Large file rejected
```bash
# Install Git LFS
git lfs install
git lfs track "*.psd" "*.zip" "*.tar.gz"
git add .gitattributes
```

---

## Quick Reference Commands

```bash
# Check status
git status

# View commit history
git log --oneline -10

# Create feature branch
git checkout -b feature/driver-onboarding

# Stage and commit
git add .
git commit -m "feat(driver): add accreditation workflow"

# Push feature branch
git push origin feature/driver-onboarding

# Create PR via GitHub web or CLI
gh pr create --title "feat: driver onboarding" --body "..."

# Sync with main
git checkout main
git pull origin main
git checkout feature/driver-onboarding
git rebase main
```

---

## Next Steps After GitHub Setup

1. ✅ GitHub repository created and code pushed
2. ✅ Branch protection configured
3. ✅ Secrets added for CI/CD
4. ⏳ Set up CI/CD pipeline (`.github/workflows/ci.yml`)
5. ⏳ Configure dependabot for security updates
6. ⏳ Add issue templates and PR templates
7. ⏳ Start Feature #2: Driver Onboarding & Accreditation

---

*Document created as part of Feature #1 completion - see docs/steps/feature-01-auth.md*