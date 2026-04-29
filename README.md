git commit -m "first commit"
git branch -M main# CORE EYE - AI Biometric Attendance System

A cutting-edge biometric attendance system powered by AI face recognition, built with React, Firebase, and Google's Gemini AI.

## Features

- **Biometric Face Recognition**: Uses AI to verify identities with high precision
- **Real-time Attendance Tracking**: Live monitoring and logging of attendance
- **Voice Feedback**: Text-to-speech announcements for user interactions
- **Secure Database**: Firebase Firestore for data persistence
- **Modern UI**: Sleek dark theme with smooth animations
- **Responsive Design**: Works on desktop and mobile devices

## Tech Stack

- **Frontend**: React 18, Vite, Tailwind CSS
- **Backend**: Firebase (Firestore, Authentication)
- **AI**: Google Gemini 2.5 Flash for face recognition and TTS
- **Icons**: Lucide React
- **Deployment**: Vercel

## Setup

1. **Clone the repository**
   ```bash
   git clone <your-repo-url>
   cd ai-attendance-system
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Environment Configuration**
   - Copy `.env.example` to `.env`
   - Fill in your Firebase configuration and API keys

4. **Firebase Setup**
   - Create a Firebase project
   - Enable Firestore and Authentication
   - Configure Firestore rules for your app ID

5. **Run development server**
   ```bash
   npm run dev
   ```

6. **Build for production**
   ```bash
   npm run build
   ```

## Environment Variables

Create a `.env` file with:

```env
VITE_FIREBASE_CONFIG='{"apiKey":"","authDomain":"","projectId":"","storageBucket":"","messagingSenderId":"","appId":""}'
VITE_APP_ID=ai-attendance-sys
VITE_GEMINI_API_KEY=your-gemini-api-key
VITE_INITIAL_AUTH_TOKEN=optional-custom-token
```

## Deployment to Vercel

1. Push your code to GitHub
2. Connect your GitHub repo to Vercel
3. Add environment variables in Vercel dashboard
4. Deploy!

## Firebase Security Rules

Example Firestore rules:

```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /artifacts/{appId}/public/data/{document=**} {
      allow read, write: if request.auth != null;
    }
  }
}
```

## Usage

1. **Enrollment**: Register new students with face capture
2. **Directory**: View and manage registered students
3. **Scanner**: Real-time face recognition for attendance
4. **History**: View attendance logs

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Submit a pull request

## License

MIT License - see LICENSE file for details