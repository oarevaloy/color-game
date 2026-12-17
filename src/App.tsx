import React, { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { GameShell } from './components/GameShell';
import { LandingScreen } from './components/LandingScreen';
import {
  auth,
  createHostedRoom,
  hasPendingCreateRoom,
  isAuthorizedHostUser,
  markPendingCreateRoom,
  resolveHostRedirectResult,
  signInGuestAnonymously,
  signInHostWithGoogle,
  signOutCurrentUser,
  verifyRoomExists,
} from './game/firebase';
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
  | { mode: 'online'; roomCode: string; myUid: string; isCreator: boolean }
  | { mode: 'practice' };

const OnlineSession: React.FC<{
  roomCode: string;
  myUid: string;
  isCreator: boolean;
  initialProfile: PlayerCustomProfile;
  onProfilePersisted: (next: PlayerCustomProfile) => void;
}> = ({ roomCode, myUid, isCreator, initialProfile, onProfilePersisted }) => {
  const engine = useOnlineGameEngine(
    roomCode,
    myUid,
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
  const [hostEmail, setHostEmail] = useState<string | null>(null);
  const [connectingAction, setConnectingAction] = useState<
    'create' | 'join' | null
  >(() => (hasPendingCreateRoom() ? 'create' : null));
  const [connectError, setConnectError] = useState<string | null>(null);

  const profileRef = useRef(profile);
  useEffect(() => {
    profileRef.current = profile;
  }, [profile]);

  const handleChangeProfile = useCallback((next: PlayerCustomProfile) => {
    setProfile(next);
    saveProfile(next);
  }, []);

  // Escuchar estado de sesión del anfitrión y completar redirección de Google en móvil si existía
  useEffect(() => {
    let active = true;

    const finishCreateRoom = async (hostUid: string) => {
      const curProfile = profileRef.current;
      const finalProfile: PlayerCustomProfile = {
        ...curProfile,
        name: curProfile.name.trim() || 'Anfitrión',
      };
      setProfile(finalProfile);
      saveProfile(finalProfile);
      clearLegacyPlayroomHash();

      const roomCode = generateRoomCode(4);
      await createHostedRoom(roomCode, hostUid, finalProfile);
      if (active) {
        setSession({
          mode: 'online',
          roomCode,
          myUid: hostUid,
          isCreator: true,
        });
      }
    };

    const unsubAuth = onAuthStateChanged(auth, (user) => {
      if (!active) return;
      if (isAuthorizedHostUser(user)) {
        setHostEmail(user?.email ?? null);
      } else {
        setHostEmail(null);
      }
    });

    if (hasPendingCreateRoom()) {
      resolveHostRedirectResult()
        .then(async (redirectUser) => {
          const user = redirectUser ?? auth.currentUser;
          markPendingCreateRoom(false);
          if (isAuthorizedHostUser(user) && user) {
            await finishCreateRoom(user.uid);
          }
        })
        .catch((err) => {
          if (active) {
            setConnectError(
              err instanceof Error
                ? err.message
                : 'No se pudo completar el inicio de sesión con Google.'
            );
          }
        })
        .finally(() => {
          if (active) setConnectingAction(null);
        });
    }

    return () => {
      active = false;
      unsubAuth();
    };
  }, []);

  const handleCreateRoom = useCallback(async () => {
    setConnectingAction('create');
    setConnectError(null);

    try {
      const user = await signInHostWithGoogle();
      if (!user) {
        // Redirigiendo a Google en móvil; se completará al volver
        return;
      }

      const finalProfile: PlayerCustomProfile = {
        ...profileRef.current,
        name: profileRef.current.name.trim() || 'Anfitrión',
      };
      setProfile(finalProfile);
      saveProfile(finalProfile);
      clearLegacyPlayroomHash();

      const roomCode = generateRoomCode(4);
      await createHostedRoom(roomCode, user.uid, finalProfile);

      setSession({
        mode: 'online',
        roomCode,
        myUid: user.uid,
        isCreator: true,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (/permission/i.test(msg)) {
        setConnectError(
          'Firebase rechazó crear la sala. Verifica que publicaste las reglas de Realtime Database y activaste Google Sign-In.'
        );
      } else {
        setConnectError(msg || 'No se pudo crear la sala.');
      }
    } finally {
      setConnectingAction(null);
    }
  }, []);

  const handleJoinRoom = useCallback(async (rawCode: string) => {
    const cleanCode = normalizeRoomCode(rawCode);
    if (!cleanCode) return;

    setConnectingAction('join');
    setConnectError(null);

    try {
      const user = await signInGuestAnonymously();
      const exists = await verifyRoomExists(cleanCode);
      if (!exists) {
        setConnectError(
          `No encontramos la sala ${cleanCode}. Pide el enlace o código activo al anfitrión.`
        );
        return;
      }

      const finalProfile: PlayerCustomProfile = {
        ...profileRef.current,
        name: profileRef.current.name.trim() || 'Jugador',
      };
      setProfile(finalProfile);
      saveProfile(finalProfile);
      clearLegacyPlayroomHash();

      setSession({
        mode: 'online',
        roomCode: cleanCode,
        myUid: user.uid,
        isCreator: false,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (/permission/i.test(msg)) {
        setConnectError(
          'No se pudo acceder a la sala. Verifica que el acceso Anónimo esté activo en Firebase Authentication.'
        );
      } else {
        setConnectError(msg || 'No se pudo unir a la sala.');
      }
    } finally {
      setConnectingAction(null);
    }
  }, []);

  const handleSignOutHost = useCallback(async () => {
    await signOutCurrentUser();
    setHostEmail(null);
  }, []);

  if (session.mode === 'online') {
    return (
      <OnlineSession
        roomCode={session.roomCode}
        myUid={session.myUid}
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
      hostEmail={hostEmail}
      onSignOutHost={() => void handleSignOutHost()}
      connectingAction={connectingAction}
      connectError={connectError}
      onCreateRoom={() => void handleCreateRoom()}
      onJoinRoom={(code) => void handleJoinRoom(code)}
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
