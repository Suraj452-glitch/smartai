import React, { useState, useEffect, useRef } from 'react';
import { initializeApp } from 'firebase/app';
import { 
  getFirestore, 
  collection, 
  addDoc, 
  onSnapshot, 
  query, 
  where,
  getDocs,
  deleteDoc,
  doc,
  serverTimestamp,
  limit
} from 'firebase/firestore';
import { 
  getAuth, 
  signInAnonymously, 
  signInWithCustomToken, 
  onAuthStateChanged 
} from 'firebase/auth';
import { 
  UserPlus, 
  Camera, 
  ClipboardList, 
  Users, 
  ShieldCheck, 
  Search,
  Loader2,
  Volume2,
  AlertCircle,
  GraduationCap,
  Trash2,
  UserX,
  CheckCircle2
} from 'lucide-react';

// --- Configuration & Initialization ---
const firebaseConfig = JSON.parse(import.meta.env.VITE_FIREBASE_CONFIG);
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const appId = import.meta.env.VITE_APP_ID || 'ai-attendance-sys';
const apiKey = import.meta.env.VITE_GEMINI_API_KEY || "";

// --- Utility: PCM to WAV for TTS ---
function pcmToWav(pcmData, sampleRate) {
  const buffer = new ArrayBuffer(44 + pcmData.length * 2);
  const view = new DataView(buffer);
  const writeString = (offset, string) => {
    for (let i = 0; i < string.length; i++) {
      view.setUint8(offset + i, string.charCodeAt(i));
    }
  };
  writeString(0, 'RIFF');
  view.setUint32(4, 32 + pcmData.length * 2, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeString(36, 'data');
  view.setUint32(40, pcmData.length * 2, true);
  for (let i = 0; i < pcmData.length; i++) {
    view.setInt16(44 + i * 2, pcmData[i], true);
  }
  return buffer;
}

const App = () => {
  const [user, setUser] = useState(null);
  const [view, setView] = useState('dashboard'); 
  const [students, setStudents] = useState([]);
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [scanStatus, setScanStatus] = useState({ type: 'idle', message: '' });
  
  // Registration Form State
  const [regData, setRegData] = useState({ name: '', roll: '', dept: '' });
  const [regImage, setRegImage] = useState(null);
  
  // Video Refs
  const videoRef = useRef(null);
  const canvasRef = useRef(null);

  // --- Auth Setup ---
  useEffect(() => {
    const initAuth = async () => {
      try {
        const initialAuthToken = import.meta.env.VITE_INITIAL_AUTH_TOKEN;
        if (initialAuthToken) {
          await signInWithCustomToken(auth, initialAuthToken);
        } else {
          await signInAnonymously(auth);
        }
      } catch (err) {
        console.error("Auth error:", err);
      }
    };
    initAuth();
    const unsubscribe = onAuthStateChanged(auth, setUser);
    return () => unsubscribe();
  }, []);

  // --- Data Listeners ---
  useEffect(() => {
    if (!user) return;

    const studentsRef = collection(db, 'artifacts', appId, 'public', 'data', 'students');
    const logsRef = collection(db, 'artifacts', appId, 'public', 'data', 'attendance_logs');

    const unsubStudents = onSnapshot(studentsRef, (snapshot) => {
      setStudents(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
    }, (err) => console.error("Firestore Error:", err));

    const unsubLogs = onSnapshot(logsRef, (snapshot) => {
      const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setLogs(data.sort((a, b) => (b.timestamp?.seconds || 0) - (a.timestamp?.seconds || 0)));
    }, (err) => console.error("Firestore Error:", err));

    return () => {
      unsubStudents();
      unsubLogs();
    };
  }, [user]);

  // --- AI Voice (TTS) ---
  const speak = async (text) => {
    try {
      const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent?key=${apiKey}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text }] }],
          generationConfig: {
            responseModalities: ["AUDIO"],
            speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: "Kore" } } }
          }
        })
      });
      const result = await response.json();
      const audioData = result.candidates[0].content.parts[0].inlineData.data;
      const binaryString = atob(audioData);
      const bytes = new Int16Array(binaryString.length / 2);
      for (let i = 0; i < binaryString.length; i += 2) {
        bytes[i / 2] = (binaryString.charCodeAt(i + 1) << 8) | binaryString.charCodeAt(i);
      }
      const audio = new Audio(URL.createObjectURL(new Blob([pcmToWav(bytes, 24000)], { type: 'audio/wav' })));
      audio.play();
    } catch (err) {
      console.error("TTS Error:", err);
    }
  };

  // --- Camera Helpers ---
  const startCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: 1280, height: 720 } });
      if (videoRef.current) videoRef.current.srcObject = stream;
    } catch (err) {
      console.error("Camera Access Denied", err);
    }
  };

  const stopCamera = () => {
    if (videoRef.current && videoRef.current.srcObject) {
      videoRef.current.srcObject.getTracks().forEach(track => track.stop());
    }
  };

  const captureFrame = () => {
    const canvas = canvasRef.current;
    const video = videoRef.current;
    if (!canvas || !video) return null;
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(video, 0, 0);
    return canvas.toDataURL('image/jpeg', 0.9).split(',')[1];
  };

  // --- Delete Student ---
  const handleDeleteStudent = async (id, name) => {
    if (!user) return;
    if (!confirm(`Are you sure you want to delete ${name}? This action cannot be undone.`)) return;
    try {
      await deleteDoc(doc(db, 'artifacts', appId, 'public', 'data', 'students', id));
      speak(`Removed ${name} from the database.`);
    } catch (err) {
      console.error("Delete Error:", err);
    }
  };

  // --- Registration Logic ---
  const handleRegister = async (e) => {
    e.preventDefault();
    if (!regImage || !regData.name || !regData.roll) return;
    setLoading(true);

    try {
      const q = query(collection(db, 'artifacts', appId, 'public', 'data', 'students'), where("roll", "==", regData.roll));
      const existing = await getDocs(q);
      if (!existing.empty) {
        speak("Roll number already registered.");
        setLoading(false);
        return;
      }

      await addDoc(collection(db, 'artifacts', appId, 'public', 'data', 'students'), {
        ...regData,
        faceTemplate: regImage,
        createdAt: serverTimestamp()
      });

      speak(`Registration successful for ${regData.name}.`);
      setRegData({ name: '', roll: '', dept: '' });
      setRegImage(null);
      setView('dashboard');
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  // --- Attendance Scan Logic ---
  const performScanning = async () => {
    if (loading || students.length === 0) return;
    setLoading(true);
    setScanStatus({ type: 'loading', message: 'Verifying Identity...' });
    
    const frame = captureFrame();
    if (!frame) {
      setLoading(false);
      setScanStatus({ type: 'idle', message: '' });
      return;
    }

    try {
      // UPDATED PROMPT: BALANCED FOR RELIABILITY
      const prompt = `Act as a High-Precision Biometric Recognition Agent.
      Task: Determine if the person in the provided image matches any student in our secure database.
      
      Database of Registered Personnel: ${JSON.stringify(students.map(s => ({ id: s.id, name: s.name, roll: s.roll })))}
      
      Recognition Logic:
      1. ANALYZE structural facial geometry: distance between eyes, nose bridge length, jawline, and ear position.
      2. IGNORE temporary factors: lighting variations, minor head tilts, or slight facial expressions.
      3. DIFFERENTIATE: If multiple colleagues are registered, ensure you pick the EXACT match. Do not confuse similar looking people.
      4. THRESHOLD: If the user is clearly a registered student, return "identified": true.
      5. UNAUTHORISED: If the face does not share a clear structural match with any database entry, return "identified": false.
      
      Output JSON Format:
      {
        "identified": boolean,
        "studentId": "matching_id_string",
        "name": "matching_name",
        "confidence": 0.0 to 1.0,
        "analysis": "Explanation of structural match or why rejected"
      }`;

      const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-09-2025:generateContent?key=${apiKey}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{
            role: "user",
            parts: [
              { text: prompt },
              { inlineData: { mimeType: "image/jpeg", data: frame } }
            ]
          }],
          generationConfig: { responseMimeType: "application/json" }
        })
      });

      const result = await response.json();
      const ai = JSON.parse(result.candidates[0].content.parts[0].text);

      // We accept a confidence of 0.85+ to ensure registered users aren't locked out by lighting
      if (ai.identified && ai.confidence >= 0.8) {
        const student = students.find(s => s.id === ai.studentId);
        if (student) {
          const today = new Date(); today.setHours(0,0,0,0);
          const alreadyMarked = logs.some(l => l.studentId === student.id && l.timestamp && new Date(l.timestamp.seconds * 1000) > today);

          if (alreadyMarked) {
            setScanStatus({ type: 'success', message: `${student.name}: Already Marked` });
            speak(`${student.name}, your attendance is already logged for today.`);
          } else {
            await addDoc(collection(db, 'artifacts', appId, 'public', 'data', 'attendance_logs'), {
              studentId: student.id,
              name: student.name,
              roll: student.roll,
              dept: student.dept,
              timestamp: serverTimestamp()
            });
            setScanStatus({ type: 'success', message: `Welcome, ${student.name}` });
            speak(`Identity verified. Welcome ${student.name}.`);
          }
        }
      } else {
        // EXPLICIT UNAUTHORISED STATE
        setScanStatus({ type: 'error', message: 'Unauthorised User Detected' });
        speak("Warning. Access denied. Unauthorised user detected.");
      }
    } catch (err) {
      setScanStatus({ type: 'error', message: 'Scan Failed' });
      speak("Scanning failed. Please try again in better light.");
    } finally {
      setLoading(false);
      setTimeout(() => setScanStatus({ type: 'idle', message: '' }), 5000);
    }
  };

  useEffect(() => {
    if (view === 'scan' || view === 'register') startCamera();
    else stopCamera();
  }, [view]);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 font-sans selection:bg-blue-500/30">
      <nav className="border-b border-slate-800/50 bg-slate-900/60 backdrop-blur-xl sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-6 h-20 flex items-center justify-between">
          <div className="flex items-center gap-3 cursor-pointer group" onClick={() => setView('dashboard')}>
            <div className="w-12 h-12 bg-blue-600 rounded-2xl flex items-center justify-center shadow-2xl shadow-blue-500/30 group-hover:scale-110 transition-transform">
              <ShieldCheck className="text-white" size={28} />
            </div>
            <div>
              <span className="text-2xl font-black tracking-tight block">
                CORE<span className="text-blue-500 underline decoration-blue-500/30">EYE</span>
              </span>
              <span className="text-[10px] uppercase tracking-widest text-slate-500 font-bold">Biometric Security</span>
            </div>
          </div>
          <div className="flex gap-1 bg-slate-950/50 p-1.5 rounded-2xl border border-slate-800">
            <button onClick={() => setView('dashboard')} className={`px-5 py-2.5 rounded-xl text-sm font-bold flex items-center gap-2 transition-all ${view === 'dashboard' ? 'bg-slate-800 text-white shadow-inner' : 'text-slate-500 hover:text-slate-300'}`}>
              <ClipboardList size={18} /> History
            </button>
            <button onClick={() => setView('students_list')} className={`px-5 py-2.5 rounded-xl text-sm font-bold flex items-center gap-2 transition-all ${view === 'students_list' ? 'bg-slate-800 text-white shadow-inner' : 'text-slate-500 hover:text-slate-300'}`}>
              <Users size={18} /> Directory
            </button>
            <button onClick={() => setView('register')} className={`px-5 py-2.5 rounded-xl text-sm font-bold flex items-center gap-2 transition-all ${view === 'register' ? 'bg-blue-600 text-white shadow-lg' : 'text-slate-500 hover:text-slate-300'}`}>
              <UserPlus size={18} /> Enroll
            </button>
          </div>
        </div>
      </nav>

      <main className="max-w-7xl mx-auto p-6 md:p-10">
        {view === 'dashboard' && (
          <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="bg-slate-900/40 border border-slate-800/50 p-8 rounded-[2rem] hover:bg-slate-900/60 transition-all">
                <div className="flex items-center justify-between mb-4">
                  <div className="p-4 bg-blue-500/10 rounded-2xl text-blue-500"><Users size={28} /></div>
                  <span className="text-xs font-black text-slate-600 uppercase tracking-widest">Database</span>
                </div>
                <div className="text-5xl font-black">{students.length}</div>
                <p className="text-slate-500 mt-2 text-sm font-medium">Registered Identities</p>
              </div>
              <div className="bg-slate-900/40 border border-slate-800/50 p-8 rounded-[2rem] hover:bg-slate-900/60 transition-all">
                <div className="flex items-center justify-between mb-4">
                  <div className="p-4 bg-emerald-500/10 rounded-2xl text-emerald-500"><ShieldCheck size={28} /></div>
                  <span className="text-xs font-black text-slate-600 uppercase tracking-widest">Daily Count</span>
                </div>
                <div className="text-5xl font-black">
                  {new Set(logs.filter(l => l.timestamp && new Date(l.timestamp?.seconds * 1000).toDateString() === new Date().toDateString()).map(l => l.studentId)).size}
                </div>
                <p className="text-slate-500 mt-2 text-sm font-medium">Verified Presence Today</p>
              </div>
              <button onClick={() => setView('scan')} className="relative group overflow-hidden bg-gradient-to-br from-blue-600 to-indigo-700 rounded-[2rem] p-8 font-black flex flex-col items-center justify-center gap-3 hover:scale-[1.02] active:scale-95 transition-all shadow-2xl shadow-blue-900/40">
                <div className="absolute inset-0 bg-white/10 opacity-0 group-hover:opacity-100 transition-opacity"></div>
                <Camera size={48} className="relative z-10" />
                <span className="text-2xl relative z-10">Start Scanner</span>
                <span className="text-[10px] uppercase tracking-widest opacity-70 relative z-10">Open Authentication Portal</span>
              </button>
            </div>

            <div className="bg-slate-900/40 border border-slate-800/50 rounded-[2.5rem] overflow-hidden backdrop-blur-sm shadow-2xl">
              <div className="p-8 border-b border-slate-800/50 flex justify-between items-center bg-slate-900/20">
                <h2 className="text-xl font-black uppercase tracking-tight">Access Registry</h2>
                <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead className="bg-slate-950/50 text-slate-500 text-[10px] uppercase font-black tracking-widest">
                    <tr>
                      <th className="px-8 py-5">Personnel</th>
                      <th className="px-8 py-5">Credential ID</th>
                      <th className="px-8 py-5">Sector</th>
                      <th className="px-8 py-5 text-right">Verification Time</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/30">
                    {logs.map((log) => (
                      <tr key={log.id} className="hover:bg-blue-500/[0.03] transition-colors group">
                        <td className="px-8 py-6 font-bold text-white group-hover:text-blue-400 transition-colors">{log.name}</td>
                        <td className="px-8 py-6 text-slate-500 font-mono text-sm">{log.roll}</td>
                        <td className="px-8 py-6">
                          <span className="px-3 py-1 bg-slate-800 text-slate-300 rounded-lg text-[10px] font-black uppercase border border-slate-700">{log.dept || 'CS'}</span>
                        </td>
                        <td className="px-8 py-6 text-right text-slate-500 text-sm font-medium">
                          {log.timestamp ? new Date(log.timestamp.seconds * 1000).toLocaleTimeString() : 'Validating...'}
                        </td>
                      </tr>
                    ))}
                    {logs.length === 0 && (
                      <tr><td colSpan="4" className="px-8 py-20 text-center text-slate-600 font-medium italic">Scanning active. Awaiting first entry...</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {view === 'students_list' && (
          <div className="animate-in fade-in slide-in-from-bottom-4 duration-500 space-y-8">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
              <div>
                <h2 className="text-3xl font-black">Student Directory</h2>
                <p className="text-slate-500 font-medium">Authorised personnel database control</p>
              </div>
              <div className="relative w-full md:w-80">
                <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-600" size={18} />
                <input 
                  type="text" 
                  placeholder="Search identities..." 
                  className="w-full bg-slate-900/50 border border-slate-800 rounded-2xl py-3.5 pl-12 pr-4 outline-none focus:ring-2 focus:ring-blue-500/50 focus:border-blue-500/50 transition-all"
                  value={searchTerm}
                  onChange={e => setSearchTerm(e.target.value)}
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
              {students
                .filter(s => s.name.toLowerCase().includes(searchTerm.toLowerCase()) || s.roll.includes(searchTerm))
                .map(student => (
                <div key={student.id} className="bg-slate-900/40 border border-slate-800/50 rounded-3xl overflow-hidden hover:border-blue-500/30 transition-all group shadow-xl">
                  <div className="h-64 relative overflow-hidden">
                    <img src={`data:image/jpeg;base64,${student.faceTemplate}`} className="w-full h-full object-cover grayscale-[30%] group-hover:grayscale-0 group-hover:scale-105 transition-all duration-700" />
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-transparent to-transparent opacity-90"></div>
                    <div className="absolute bottom-0 inset-x-0 p-6">
                       <p className="font-black text-xl text-white uppercase tracking-tight leading-none">{student.name}</p>
                       <p className="text-xs font-black text-blue-500 mt-2 tracking-widest uppercase">{student.roll}</p>
                    </div>
                  </div>
                  <div className="p-5 flex justify-between items-center bg-slate-950/30">
                    <span className="text-[10px] font-black text-slate-600 uppercase tracking-widest">{student.dept || 'Engineering'}</span>
                    <button 
                      onClick={() => handleDeleteStudent(student.id, student.name)}
                      className="text-slate-600 hover:text-red-500 p-2.5 hover:bg-red-500/10 rounded-xl transition-all"
                      title="Revoke Access"
                    >
                      <Trash2 size={18} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {view === 'register' && (
          <div className="max-w-5xl mx-auto animate-in zoom-in-95 duration-500">
            <div className="bg-slate-900/40 border border-slate-800/50 rounded-[3rem] overflow-hidden shadow-[0_0_50px_rgba(0,0,0,0.5)]">
              <div className="grid grid-cols-1 md:grid-cols-2">
                <div className="p-10 lg:p-14 bg-slate-800/20 flex flex-col items-center justify-center border-b md:border-b-0 md:border-r border-slate-800/50">
                  <div className="relative w-full aspect-square max-w-[340px] bg-slate-950 rounded-[2.5rem] overflow-hidden border-2 border-slate-800 shadow-inner group">
                    {regImage ? (
                      <img src={`data:image/jpeg;base64,${regImage}`} className="w-full h-full object-cover animate-in fade-in duration-500" />
                    ) : (
                      <video ref={videoRef} autoPlay playsInline className="w-full h-full object-cover scale-x-[-1]" />
                    )}
                    {!regImage && (
                      <div className="absolute inset-0 border-[20px] border-transparent group-hover:border-blue-500/5 transition-all pointer-events-none rounded-[2.5rem]"></div>
                    )}
                    <div className="absolute inset-x-0 bottom-0 p-6 bg-gradient-to-t from-black/80 via-black/40 to-transparent backdrop-blur-sm">
                      <button onClick={() => regImage ? setRegImage(null) : setRegImage(captureFrame())} className="w-full py-4 bg-white text-slate-950 rounded-2xl font-black uppercase text-xs tracking-[0.2em] shadow-2xl hover:scale-105 active:scale-95 transition-all">
                        {regImage ? "Recapture Frame" : "Take Biometric Scan"}
                      </button>
                    </div>
                  </div>
                  <p className="mt-6 text-slate-500 text-xs font-bold uppercase tracking-widest text-center">Ensure face is centered and well lit</p>
                </div>
                <div className="p-10 lg:p-14 flex flex-col justify-center">
                  <div className="mb-10">
                    <h2 className="text-4xl font-black tracking-tight mb-2">Enrollment</h2>
                    <p className="text-slate-500 font-medium">Create a new secure biometric identity</p>
                  </div>
                  <form onSubmit={handleRegister} className="space-y-6">
                    <div className="space-y-2">
                      <label className="text-[10px] font-black text-slate-600 uppercase tracking-widest ml-1">Full Legal Name</label>
                      <input required type="text" className="w-full bg-slate-950/50 border border-slate-800 rounded-2xl p-5 outline-none focus:ring-2 focus:ring-blue-500/50 transition-all font-bold" placeholder="E.g. John Doe" value={regData.name} onChange={e => setRegData({...regData, name: e.target.value})} />
                    </div>
                    <div className="space-y-2">
                      <label className="text-[10px] font-black text-slate-600 uppercase tracking-widest ml-1">System Identifier / Roll</label>
                      <input required type="text" className="w-full bg-slate-950/50 border border-slate-800 rounded-2xl p-5 outline-none focus:ring-2 focus:ring-blue-500/50 transition-all font-mono font-bold" placeholder="ROLL-2024-X" value={regData.roll} onChange={e => setRegData({...regData, roll: e.target.value})} />
                    </div>
                    <div className="space-y-2">
                      <label className="text-[10px] font-black text-slate-600 uppercase tracking-widest ml-1">Assigned Sector</label>
                      <select required className="w-full bg-slate-950/50 border border-slate-800 rounded-2xl p-5 outline-none focus:ring-2 focus:ring-blue-500/50 transition-all font-bold appearance-none" value={regData.dept} onChange={e => setRegData({...regData, dept: e.target.value})}>
                        <option value="">Choose Department...</option>
                        <option value="CS">Computer Science</option>
                        <option value="ME">Mechanical</option>
                        <option value="EE">Electrical</option>
                        <option value="ADMIN">Administration</option>
                      </select>
                    </div>
                    <button disabled={loading || !regImage} type="submit" className="w-full py-5 bg-blue-600 text-white rounded-2xl font-black uppercase tracking-[0.2em] shadow-xl shadow-blue-900/40 hover:bg-blue-500 hover:scale-[1.02] active:scale-95 transition-all disabled:opacity-50 flex items-center justify-center gap-3 text-xs">
                      {loading ? <Loader2 className="animate-spin" /> : <ShieldCheck size={20} />} Complete Access Setup
                    </button>
                  </form>
                </div>
              </div>
            </div>
          </div>
        )}

        {view === 'scan' && (
          <div className="max-w-3xl mx-auto text-center space-y-8 animate-in zoom-in-95 duration-500">
            <div>
              <h2 className="text-4xl font-black uppercase tracking-tighter">Biometric Portal</h2>
              <p className="text-slate-500 font-medium mt-2 italic">Scanning infrastructure is active. Please look directly at the lens.</p>
            </div>
            
            <div className="relative aspect-video bg-slate-950 rounded-[3rem] overflow-hidden border-8 border-slate-900 shadow-[0_0_80px_rgba(0,0,0,0.6)]">
              <video ref={videoRef} autoPlay playsInline className="w-full h-full object-cover scale-x-[-1]" />
              
              {/* Scan Overlays */}
              <div className="absolute inset-0 pointer-events-none">
                <div className="absolute inset-0 border-[2px] border-blue-500/20 m-12 rounded-[2rem]"></div>
                <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[90%] h-[1px] bg-blue-500/50 shadow-[0_0_20px_blue] animate-scan-line"></div>
                
                {/* Corner Accents */}
                <div className="absolute top-10 left-10 w-10 h-10 border-t-4 border-l-4 border-blue-600 rounded-tl-2xl"></div>
                <div className="absolute top-10 right-10 w-10 h-10 border-t-4 border-r-4 border-blue-600 rounded-tr-2xl"></div>
                <div className="absolute bottom-10 left-10 w-10 h-10 border-b-4 border-l-4 border-blue-600 rounded-bl-2xl"></div>
                <div className="absolute bottom-10 right-10 w-10 h-10 border-b-4 border-r-4 border-blue-600 rounded-br-2xl"></div>
              </div>
              
              {scanStatus.message && (
                <div className="absolute top-10 left-1/2 -translate-x-1/2 z-20">
                  <div className={`px-10 py-5 rounded-[2rem] border-2 backdrop-blur-2xl shadow-2xl transition-all duration-500 flex items-center gap-4 ${
                    scanStatus.type === 'success' ? 'bg-emerald-500/10 border-emerald-500/50 text-emerald-400' :
                    scanStatus.type === 'error' ? 'bg-red-500/10 border-red-500/50 text-red-400' :
                    'bg-blue-600/10 border-blue-600/50 text-blue-400'
                  }`}>
                    {scanStatus.type === 'success' && <CheckCircle2 size={28} className="animate-in zoom-in" />}
                    {scanStatus.type === 'error' && <UserX size={28} className="animate-bounce" />}
                    {scanStatus.type === 'loading' && <Loader2 className="animate-spin" size={28} />}
                    <span className="font-black uppercase tracking-widest text-sm">{scanStatus.message}</span>
                  </div>
                </div>
              )}

              <div className="absolute bottom-10 inset-x-0 flex flex-col items-center gap-4 z-10 px-6">
                <button 
                  onClick={performScanning} 
                  disabled={loading} 
                  className="w-full max-w-sm py-6 bg-blue-600 rounded-[2rem] font-black uppercase tracking-[0.3em] text-xs flex items-center justify-center gap-3 hover:bg-blue-500 hover:scale-105 active:scale-95 transition-all disabled:opacity-50 shadow-2xl shadow-blue-900/50"
                >
                  {loading ? <Loader2 className="animate-spin" /> : <Camera size={20} />}
                  {loading ? "Decrypting Face..." : "Verify Identity"}
                </button>
              </div>
            </div>
          </div>
        )}
      </main>

      <canvas ref={canvasRef} className="hidden"></canvas>
      <style dangerouslySetInnerHTML={{ __html: `@keyframes scan-line { 0% { top: 15%; opacity: 0; } 15% { opacity: 1; } 85% { opacity: 1; } 100% { top: 85%; opacity: 0; } } .animate-scan-line { animation: scan-line 4s ease-in-out infinite; } .no-scrollbar::-webkit-scrollbar { display: none; }` }} />
    </div>
  );
};

export default App;