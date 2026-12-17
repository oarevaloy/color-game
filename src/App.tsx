import React, { useCallback, useState } from 'react';
import { GameShell } from './components/GameShell';
import { LandingScreen } from './components/LandingScreen';
import {
  clearLegacyPlayroomHash,
  generateRoomCode,
  loadSavedProfile,
  normalizeRoomCode,
  readInviteRoomCodeFromUrl,
  saveProfile,
  type PlayerCustomProfile,
} from './game/profile';
import {
  useOnlineGameEngine,
  usePracticeGameEngine,
} from './game/useGameEngine';

type SessionState =
  | { mode: 'landing' }
  | { mode: 'online'; roomCode: string; isCreator: boolean }
  | { mode: 'practice' };

const OnlineSession: React.FC<{
  roomCode: string;
  isCreator: boolean;
  initialProfile: PlayerCustomProfile;
  onProfilePersisted: (next: PlayerCustomProfile) => void;
}> = ({ roomCode, isCreator, initialProfile, onProfilePersisted }) => {
  const engine = useOnlineGameEngine(
    roomCode,
    isCreator,
    initialProfile,
    onProfilePersisted
  );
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
  const [session, setSession] = useState<SessionState>({ mode: 'landing' });
  const [profile, setProfile] = useState<PlayerCustomProfile>(() =>
    loadSavedProfile()
  );
  const [invitedRoomCode, setInvitedRoomCode] = useState<string>(() =>
    readInviteRoomCodeFromUrl()
  );

  const handleChangeProfile = useCallback((next: PlayerCustomProfile) => {
    setProfile(next);
    saveProfile(next);
  }, []);

  const enterOnlineRoom = useCallback(
    (targetRoomCode?: string) => {
      const finalProfile: PlayerCustomProfile = {
        ...profile,
        name: profile.name.trim() || 'Jugador',
      };
      setProfile(finalProfile);
      saveProfile(finalProfile);
      clearLegacyPlayroomHash();

      const cleanCode = targetRoomCode ? normalizeRoomCode(targetRoomCode) : '';
      const isCreator = !cleanCode;
      const roomCode = cleanCode || generateRoomCode(4);

      setSession({ mode: 'online', roomCode, isCreator });
    },
    [profile]
  );

  if (session.mode === 'online') {
    return (
      <OnlineSession
        roomCode={session.roomCode}
        isCreator={session.isCreator}
        initialProfile={profile}
        onProfilePersisted={handleChangeProfile}
      />
    );
  }

  if (session.mode === 'practice') {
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
      connecting={false}
      connectError={null}
      onCreateRoom={() => enterOnlineRoom()}
      onJoinRoom={(code) => enterOnlineRoom(code)}
      onPlayPractice={() => {
        const finalProfile: PlayerCustomProfile = {
          ...profile,
          name: profile.name.trim() || 'Tú',
        };
        handleChangeProfile(finalProfile);
        setSession({ mode: 'practice' });
      }}
    />
  );
}

export default App;
