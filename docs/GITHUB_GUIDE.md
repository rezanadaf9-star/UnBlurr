# UNBLURR: GitHub and Deployment Guide

GitHub keeps your code safe and tracks every change. Vercel then publishes it as a website.

## 1. Install the tools
1. Install Visual Studio Code (code.visualstudio.com) and the Live Server extension.
2. Install Git (git-scm.com). Check it: open the VS Code terminal (Terminal, New Terminal) and run: git --version

## 2. Create the GitHub repository
1. Sign up at github.com.
2. Click New repository. Name it unblurr. Choose Private. Do not tick any box that adds a README. Click Create repository.

## 3. Upload your project (run each line in the VS Code terminal, inside the UNBLURR folder)
- git init : start tracking the folder.
- git add . : choose every file for the first save.
- git commit -m "First version" : save a snapshot.
- git branch -M main : name the main branch.
- git remote add origin https://github.com/YOUR-NAME/unblurr.git : link to your repository (copy this line from GitHub).
- git push -u origin main : upload.

Before you push, check js/config/supabase.js only contains the URL and the publishable key.

## 4. Save later changes
1. git add .
2. git commit -m "Describe what you changed"
3. git push

## 5. Publish with Vercel
1. Sign up at vercel.com using your GitHub account.
2. Click Add New, then Project. Import the unblurr repository.
3. Framework Preset: Other. Leave Build Command and Output Directory empty. Click Deploy.
4. Open the live link. In Supabase, Authentication, URL Configuration: set Site URL to this link and add the link followed by /** to Redirect URLs.
5. Custom domain: Vercel project, Settings, Domains, add your domain and follow the DNS steps shown.
6. Open robots.txt and sitemap.xml and replace YOUR-DOMAIN with your real domain, then push again.

## 6. Updates, previews, rollback
- Every git push to main updates the live site automatically.
- Pushing to another branch gives a private preview link to test first.
- To undo a bad update: Vercel, Deployments, choose an older one, then Promote to Production.

## 7. Keep it safe
Never put the database password or the service_role key in the project. Keep the repository private. Back up by pushing often.
