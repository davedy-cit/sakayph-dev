# Git Repository Implementation Guide

## Repository Structure

```
ride-hailing/
├── .github/
│   ├── workflows/
│   │   ├── ci.yml          # Continuous Integration
│   │   ├── cd.yml          # Continuous Deployment
│   │   └── tests.yml       # Test automation
│   ├── ISSUE_TEMPLATE/
│   │   ├── bug_report.md
│   │   ├── feature_request.md
│   │   └── security_report.md
│   └── PULL_REQUEST_TEMPLATE.md
├── docs/
│   ├── architecture/
│   │   ├── uml/            # All UML diagrams
│   │   ├── distance_calculator.md
│   │   ├── database_design.md
│   │   └── api_design.md
│   ├── steps/
│   │   ├── feature-01-auth.md
│   │   ├── feature-02-driver-onboarding.md
│   │   ├── feature-03-ride-booking.md
│   │   ├── feature-04-trip-execution.md
│   │   ├── feature-05-pakyawan.md
│   │   ├── feature-06-payments.md
│   │   ├── feature-07-ratings-admin.md
│   │   └── feature-08-surge-pricing.md
│   └── progress/
│       ├── sprint-1.md
│       ├── sprint-2.md
│       └── sprint-3.md
├── backend/
│   ├── sakayph/           # Django project settings
│   ├── core/              # Shared utilities
│   ├── accounts/          # Authentication & users
│   ├── rides/             # Ride management
│   ├── drivers/           # Driver & vehicle management
│   ├── payments/          # Wallet, payments, payouts
│   ├── safety/            # SOS, trusted contacts
│   ├── analytics/         # Ratings, surge, reports
│   ├── tests/             # Backend tests
│   ├── manage.py
│   ├── requirements.txt
│   ├── Dockerfile
│   ├── docker-compose.yml
│   ├── pytest.ini
│   └── .env.example
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   ├── pages/
│   │   ├── services/
│   │   ├── hooks/
│   │   ├── contexts/
│   │   ├── types/
│   │   └── utils/
│   ├── public/
│   ├── package.json
│   ├── vite.config.ts
│   ├── tailwind.config.js
│   ├── tsconfig.json
│   ├── Dockerfile
│   └── .env.example
├── PROJECT_PLAN.md
├── README.md
├── .gitignore
├── .gitattributes
├── docker-compose.yml
└── Makefile
```

## Git Configuration

### .gitignore
```gitignore
# Python
__pycache__/
*.py[cod]
*$py.class
*.so
.Python
build/
develop-eggs/
dist/
downloads/
eggs/
.eggs/
lib/
lib64/
parts/
sdist/
var/
wheels/
*.egg-info/
.installed.cfg
*.egg

# Virtual environments
venv/
env/
ENV/
.env
.venv

# Django
*.log
local_settings.py
db.sqlite3
db.sqlite3-journal
media/
staticfiles/

# Testing
.coverage
htmlcov/
.pytest_cache/
.tox/
.nox/

# IDE
.idea/
.vscode/
*.swp
*.swo
*~

# OS
.DS_Store
Thumbs.db

# Docker
.docker/

# Frontend
node_modules/
dist/
build/
.env.local
.env.*.local
*.log
npm-debug.log*
yarn-debug.log*
yarn-error.log*

# Coverage
coverage/

# Misc
*.pem
*.key
*.crt
```

### .gitattributes
```gitattributes
# Auto detect text files and perform LF normalization
* text=auto

# Python
*.py text diff=python

# JavaScript/TypeScript
*.js text diff=javascript
*.jsx text diff=javascript
*.ts text diff=typescript
*.tsx text diff=typescript

# Markdown
*.md text

# Config files
*.json text
*.yaml text
*.yml text
*.ini text
*.cfg text
*.conf text

# Docker
Dockerfile text
docker-compose*.yml text

# Shell scripts
*.sh text eol=lf

# Batch scripts
*.bat text eol=crlf

# Images - treat as binary
*.png binary
*.jpg binary
*.jpeg binary
*.gif binary
*.ico binary
*.svg binary

# Fonts
*.woff binary
*.woff2 binary
*.ttf binary
*.eot binary
```

## Branching Strategy

### Branch Types
| Branch Type | Prefix | Purpose |
|-------------|--------|---------|
| Main | `main` | Production-ready code |
| Develop | `develop` | Integration branch |
| Feature | `feature/{id}-{name}` | New features |
| Bugfix | `bugfix/{id}-{name}` | Bug fixes |
| Hotfix | `hotfix/{id}-{name}` | Urgent production fixes |
| Release | `release/{version}` | Release preparation |

### Branch Naming Convention
```
feature/1-user-authentication
feature/2-driver-onboarding
feature/3-ride-booking-matching
bugfix/45-fare-calculation-error
hotfix/12-security-patch
release/v1.0.0
```

## Commit Message Convention

### Format
```
<type>(<scope>): <subject>

<body>

<footer>
```

### Types
| Type | Description |
|------|-------------|
| `feat` | New feature |
| `fix` | Bug fix |
| `docs` | Documentation changes |
| `style` | Code style (formatting, etc.) |
| `refactor` | Code refactoring |
| `test` | Adding/updating tests |
| `chore` | Maintenance tasks |
| `perf` | Performance improvements |
| `security` | Security fixes |

### Scopes
- `auth` - Authentication
- `driver` - Driver features
- `passenger` - Passenger features
- `ride` - Ride management
- `payment` - Payment processing
- `api` - API changes
- `db` - Database migrations
- `ui` - Frontend UI
- `infra` - Infrastructure

### Examples
```
feat(auth): add OTP verification for login

Implements 2FA using OTP sent via SMS.
Includes rate limiting and expiry handling.

Closes #12
```

```
fix(ride): correct fare calculation for trip chains

The Isang Biyahe fare was not summing leg fares correctly.
Now properly aggregates all leg fares into single total.

Fixes #45
```

```
docs(architecture): add distance calculator documentation

Documents Google Maps API integration for distance and ETA calculation.
Includes fallback strategies and caching.
```

## Git Workflow

### Feature Development Flow
```bash
# 1. Start from develop
git checkout develop
git pull origin develop

# 2. Create feature branch
git checkout -b feature/1-user-authentication

# 3. Make changes with atomic commits
git add .
git commit -m "feat(auth): add user registration endpoint"
git commit -m "feat(auth): implement OTP verification"
git commit -m "test(auth): add unit tests for auth flow"

# 4. Push and create PR
git push origin feature/1-user-authentication
# Create PR on GitHub: feature/1-user-authentication -> develop
```

### Code Review Process
1. **Automated checks**: CI runs tests, linting, type checking
2. **Peer review**: At least 1 approval required
3. **Security review**: For auth/payment changes
4. **Merge**: Squash and merge to develop

### Release Flow
```bash
# 1. Create release branch
git checkout develop
git pull origin develop
git checkout -b release/v1.0.0

# 2. Version bump, changelog
git commit -m "chore(release): bump version to 1.0.0"
git commit -m "docs(changelog): update for v1.0.0"

# 3. Test release branch
# Deploy to staging, run E2E tests

# 4. Merge to main and tag
git checkout main
git merge --no-ff release/v1.0.0
git tag -a v1.0.0 -m "Release v1.0.0"
git push origin main --tags

# 5. Merge back to develop
git checkout develop
git merge --no-ff release/v1.0.0
git push origin develop

# 6. Delete release branch
git branch -d release/v1.0.0
git push origin --delete release/v1.0.0
```

## GitHub Actions Workflows

### CI Workflow (`.github/workflows/ci.yml`)
```yaml
name: CI

on:
  push:
    branches: [main, develop]
  pull_request:
    branches: [main, develop]

jobs:
  backend-tests:
    runs-on: ubuntu-latest
    services:
      mysql:
        image: mysql:8.0
        env:
          MYSQL_ROOT_PASSWORD: test123
          MYSQL_DATABASE: sakayph_test
        ports: ['3306:3306']
        options: --health-cmd="mysqladmin ping" --health-interval=10s --health-timeout=5s --health-retries=3
      redis:
        image: redis:7-alpine
        ports: ['6379:6379']
        options: --health-cmd="redis-cli ping" --health-interval=10s --health-timeout=5s --health-retries=3
    
    steps:
      - uses: actions/checkout@v4
      
      - name: Set up Python
        uses: actions/setup-python@v5
        with:
          python-version: '3.11'
      
      - name: Install dependencies
        run: |
          cd backend
          pip install -r requirements.txt
          pip install pytest pytest-django pytest-cov
      
      - name: Run migrations
        run: |
          cd backend
          python manage.py migrate --settings=sakayph.settings_test
      
      - name: Run tests
        run: |
          cd backend
          pytest --cov=. --cov-report=xml
      
      - name: Upload coverage
        uses: codecov/codecov-action@v3
        with:
          files: ./backend/coverage.xml

  frontend-tests:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      
      - name: Set up Node.js
        uses: actions/setup-node@v4
        with:
          node-version: '18'
          cache: 'npm'
          cache-dependency-path: frontend/package-lock.json
      
      - name: Install dependencies
        run: |
          cd frontend
          npm ci
      
      - name: Run linting
        run: |
          cd frontend
          npm run lint
      
      - name: Run type checking
        run: |
          cd frontend
          npm run type-check
      
      - name: Run tests
        run: |
          cd frontend
          npm run test -- --coverage
      
      - name: Build
        run: |
          cd frontend
          npm run build

  security-scan:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      
      - name: Run Trivy vulnerability scanner
        uses: aquasecurity/trivy-action@master
        with:
          scan-type: 'fs'
          scan-ref: '.'
          format: 'sarif'
          output: 'trivy-results.sarif'
      
      - name: Upload Trivy results
        uses: github/codeql-action/upload-sarif@v2
        with:
          sarif_file: 'trivy-results.sarif'
```

### CD Workflow (`.github/workflows/cd.yml`)
```yaml
name: CD

on:
  push:
    tags: ['v*']
  workflow_dispatch:
    inputs:
      environment:
        description: 'Deployment environment'
        required: true
        default: 'staging'
        type: choice
        options: [staging, production]

jobs:
  deploy-backend:
    runs-on: ubuntu-latest
    environment: ${{ github.event.inputs.environment || 'staging' }}
    steps:
      - uses: actions/checkout@v4
      
      - name: Build and push Docker image
        uses: docker/build-push-action@v5
        with:
          context: ./backend
          push: true
          tags: |
            ghcr.io/${{ github.repository }}/backend:${{ github.ref_name }}
            ghcr.io/${{ github.repository }}/backend:latest
      
      - name: Deploy to Kubernetes
        run: |
          # Deploy using kubectl/helm
          echo "Deploying backend to ${{ github.event.inputs.environment || 'staging' }}"

  deploy-frontend:
    runs-on: ubuntu-latest
    environment: ${{ github.event.inputs.environment || 'staging' }}
    steps:
      - uses: actions/checkout@v4
      
      - name: Build and push Docker image
        uses: docker/build-push-action@v5
        with:
          context: ./frontend
          push: true
          tags: |
            ghcr.io/${{ github.repository }}/frontend:${{ github.ref_name }}
            ghcr.io/${{ github.repository }}/frontend:latest
      
      - name: Deploy to Kubernetes
        run: |
          echo "Deploying frontend to ${{ github.event.inputs.environment || 'staging' }}"
```

## Repository Setup Commands

```bash
# Initialize repository
git init
git branch -M main

# Add remote
git remote add origin https://github.com/your-org/ride-hailing.git

# Create initial commit
git add .
git commit -m "chore: initial project structure"

# Push to remote
git push -u origin main

# Create develop branch
git checkout -b develop
git push -u origin develop

# Set up branch protection rules (via GitHub UI or CLI)
gh api repos/your-org/ride-hailing/branches/main/protection \
  --method PUT \
  --field required_status_checks='{"strict":true,"contexts":["CI"]}' \
  --field enforce_admins=true \
  --field required_pull_request_reviews='{"required_approving_review_count":1}' \
  --field restrictions=null
```

## Useful Git Aliases

Add to `~/.gitconfig`:
```ini
[alias]
    # Log formatting
    lg = log --graph --pretty=format:'%Cred%h%Creset -%C(yellow)%d%Creset %s %Cgreen(%cr) %C(bold blue)<%an>%Creset' --abbrev-commit
    lga = lg --all
    
    # Branch management
    br = branch -v
    bra = branch -av
    
    # Status shortcuts
    st = status -sb
    co = checkout
    cob = checkout -b
    
    # Commit shortcuts
    cm = commit -m
    cam = commit -am
    amend = commit --amend --no-edit
    
    # Push/pull shortcuts
    pu = push -u origin HEAD
    pullr = pull --rebase
    
    # Useful diffs
    diffc = diff --cached
    diffs = diff --stat
    
    # Cleanup
    cleanup = "!git branch --merged | grep -v '\\*\\|main\\|develop' | xargs -n 1 git branch -d"
    
    # PR helpers
    pr = "!f() { git fetch origin pull/$1/head:pr-$1 && git checkout pr-$1; }; f"
```

## Security Best Practices

1. **Never commit secrets** - Use `.env` files (gitignored) and GitHub Secrets
2. **Sign commits** - Enable GPG signing: `git config --global commit.gpgsign true`
3. **Audit dependencies** - Run `pip-audit` and `npm audit` regularly
4. **Rotate keys** - Regularly rotate API keys and tokens
5. **Review access** - Audit repository collaborators quarterly

## Migration Strategy

For existing projects:
1. Create new repository with this structure
2. Copy existing code into appropriate folders
3. Update imports and paths
4. Run tests to verify
5. Deploy from new repository