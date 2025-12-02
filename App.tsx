
import React, { useState, useEffect } from 'react';
import { type Tab } from './types';
import { ChatView } from './components/ChatView';
import { ImageGenView } from './components/ImageGenView';
import { VideoGenView } from './components/VideoGenView';
import { LiveView } from './components/LiveView';
import { ChatIcon, ImageIcon, VideoIcon, LiveIcon, SunIcon, MoonIcon, InstallPhoneIcon } from './components/icons';

const TabButton: React.FC<{
  label: string;
  icon: React.ReactNode;
  isActive: boolean;
  onClick: () => void;
}> = ({ label, icon, isActive, onClick }) => (
  <button
    onClick={onClick}
    className={`flex-1 flex flex-col sm:flex-row items-center justify-center gap-2 px-4 py-3 text-sm font-medium transition-colors rounded-md ${
      isActive
        ? 'bg-blue-600 text-white'
        : 'text-gray-600 dark:text-gray-400 hover:bg-gray-300 dark:hover:bg-gray-700 hover:text-gray-900 dark:hover:text-white'
    }`}
  >
    {icon}
    <span>{label}</span>
  </button>
);

const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<Tab>('chat');
  const [theme, setTheme] = useState(() => localStorage.getItem('theme') || 'dark');
  const [installPrompt, setInstallPrompt] = useState<any>(null);

  useEffect(() => {
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
      localStorage.setItem('theme', 'dark');
    } else {
      document.documentElement.classList.remove('dark');
      localStorage.setItem('theme', 'light');
    }
  }, [theme]);

  useEffect(() => {
    const handler = (e: any) => {
      e.preventDefault();
      setInstallPrompt(e);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const handleInstallClick = async () => {
    if (!installPrompt) return;
    installPrompt.prompt();
    const { outcome } = await installPrompt.userChoice;
    if (outcome === 'accepted') {
      setInstallPrompt(null);
    }
  };

  const toggleTheme = () => {
    setTheme(prevTheme => (prevTheme === 'dark' ? 'light' : 'dark'));
  };

  const renderContent = () => {
    switch (activeTab) {
      case 'chat':
        return <ChatView />;
      case 'image':
        return <ImageGenView />;
      case 'video':
        return <VideoGenView />;
      case 'live':
        return <LiveView />;
      default:
        return null;
    }
  };

  return (
    <div className="h-[100dvh] w-screen flex flex-col p-2 sm:p-4 font-sans bg-gray-100 dark:bg-gray-900 text-gray-900 dark:text-gray-100 transition-colors duration-300 overflow-hidden">
      <header className="text-center mb-2 sm:mb-4 relative flex-shrink-0">
        <h1 className="text-2xl sm:text-4xl font-bold text-gray-900 dark:text-white">
          Jeynaa<span className="text-blue-600 dark:text-blue-400">Bot</span>
        </h1>
        <p className="text-xs sm:text-base text-gray-600 dark:text-gray-400">Tu Asistente Estudiantil con IA</p>
        <div className="absolute top-0 right-0 flex gap-2">
          {installPrompt && (
             <button
              onClick={handleInstallClick}
              className="p-2 rounded-full text-blue-600 dark:text-blue-400 hover:bg-blue-100 dark:hover:bg-blue-900/50 transition-colors animate-pulse"
              title="Instalar Aplicación"
            >
              <InstallPhoneIcon className="w-6 h-6" />
            </button>
          )}
          <button
            onClick={toggleTheme}
            className="p-2 rounded-full text-gray-500 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors"
            aria-label="Toggle theme"
          >
            {theme === 'dark' ? <SunIcon className="w-6 h-6" /> : <MoonIcon className="w-6 h-6" />}
          </button>
        </div>
      </header>

      <div className="w-full max-w-6xl mx-auto flex-1 flex flex-col min-h-0">
        <nav className="grid grid-cols-2 sm:flex sm:flex-row gap-2 mb-2 sm:mb-4 p-2 bg-gray-200 dark:bg-gray-800 rounded-lg flex-shrink-0">
          <TabButton
            label="Chat"
            icon={<ChatIcon />}
            isActive={activeTab === 'chat'}
            onClick={() => setActiveTab('chat')}
          />
          <TabButton
            label="Imagen"
            icon={<ImageIcon />}
            isActive={activeTab === 'image'}
            onClick={() => setActiveTab('image')}
          />
          <TabButton
            label="Video"
            icon={<VideoIcon />}
            isActive={activeTab === 'video'}
            onClick={() => setActiveTab('video')}
          />
          <TabButton
            label="En Vivo"
            icon={<LiveIcon />}
            isActive={activeTab === 'live'}
            onClick={() => setActiveTab('live')}
          />
        </nav>
        
        <main className="flex-1 min-h-0 overflow-hidden rounded-lg shadow-sm relative">
          {renderContent()}
        </main>
      </div>
    </div>
  );
};

export default App;