import React, { useCallback, useRef, useState } from 'react';
import { insertCoin } from 'playroomkit';
import { GameShell } from './components/GameShell';
import { LandingScreen } from './components/LandingScreen';
import {
  clearLegacyPlayroomHash,
  loadSavedProfile,
  normalizeRoomCode,
  readInviteRoomCodeFromUrl,
  saveProfile,
  type PlayerCustomProfile,
} from './game/profile';
import {
  usePlayroomGameEngine,
  usePracticeGameEngine,
} from './game/useGameEngine';

type SessionMode = 'landing' | 'playroom' | 'practice';

const PlayroomSession: React.FC<{
  initialProfile: PlayerCustomProfile;
  onProfilePersisted: (next: PlayerCustomProfile) => void;
}> = ({ initialProfile, onProfilePersisted }) => {
  const engine = usePlayroomGameEngine(initialProfile, onProfilePersisted);
  return <GameShell engine={engine} />;
};

const PracticeSession: React.FC<{
  initialProfile: PlayerCustomProfile;
  onProfilePersisted: (next: PlayerCustomProfile) => void;
}> = ({ initialProfile, onProfilePersisted }) => {
  const engine = usePracticeGameEngine(initialProfile, onProfilePersisted);
  return <GameShell engine={engine} />;
};

export function App() {
  const [sessionMode, setSessionMode] = useState<SessionMode>('landing');
  const [profile, setProfile] = useState<PlayerCustomProfile>(() =>
    loadSavedProfile()
  );
  const [invitedRoomCode, setInvitedRoomCode] = useState<string>(() =>
    readInviteRoomCodeFromUrl()
  );
  const [connecting, setConnecting] = useState(false);
  const [connectError, setConnectError] = useState<string | null>(null);
  const coinStartedRef = useRef(false);

  const handleChangeProfile = useCallback((next: PlayerCustomProfile) => {
    setProfile(next);
    saveProfile(next);
  }, []);

  const connectPlayroom = useCallback(
    async (targetRoomCode?: string) => {
      if (coinStartedRef.current) return;
      coinStartedRef.current = true;
      setConnecting(true);
      setConnectError(null);

      // Persistir perfil antes de entrar a la sala
      const finalProfile: PlayerCustomProfile = {
        ...profile,
        name: profile.name.trim() || 'Jugador',
      };
      setProfile(finalProfile);
      saveProfile(finalProfile);

      // Limpiar cualquier hash #r= antiguo para que Playroom respete roomCode
      clearLegacyPlayroomHash();

      const cleanCode = targetRoomCode ? normalizeRoomCode(targetRoomCode) : '';

      try {
        await insertCoin({
          skipLobby: true,
          maxPlayersPerRoom: 10,
          ...(cleanCode ? { roomCode: cleanCode } : {}),
        });
        setSessionMode('playroom');
      } catch (err) {
        coinStartedRef.current = false;
        setConnectError(
          err instanceof Error
            ? `No se pudo conectar a la sala: ${err.message}. Puedes reintentar o practicar contra Bots.`
            : 'No se pudo conectar a la sala. Revisa tu conexión o prueba el modo Práctica contra Bots.'
        );
      } finally {
        setConnecting(false);
      }
    },
    [profile]
  );

  if (sessionMode === 'playroom') {
    return (
      <PlayroomSession
        initialProfile={profile}
        onProfilePersisted={handleChangeProfile}
      />
    );
  }

  if (sessionMode === 'practice') {
    return (
      <PracticeSession
        initialProfile={profile}
        onProfilePersisted={handleChangeProfile}
      />
    );
  }

  return (
    <LandingScreen
      profile={profile}
      onChangeProfile={handleChangeProfile}
      invitedRoomCode={invitedRoomCode}
      onClearInvitedRoom={() => {
        setInvitedRoomCode('');
        if (typeof window !== 'undefined') {
          window.history.replaceState(null, '', window.location.pathname);
        }
      }}
      connecting={connecting}
      connectError={connectError}
      onCreateRoom={() => void connectPlayroom()}
      onJoinRoom={(code) => void connectPlayroom(code)}
      onPlayPractice={() => {
        const finalProfile: PlayerCustomProfile = {
          ...profile,
          name: profile.name.trim() || 'Tú',
        };
        handleChangeProfile(finalProfile);
        setSessionMode('practice');
      }}
    />
  );
}

export default App;
