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
  clearActiveRoomSession,
  clearRoomCodeFromUrl,
  generateRoomCode,
  loadActiveRoomSession,
  loadSavedProfile,
  normalizeRoomCode,
  readInviteRoomCodeFromUrl,
  saveActiveRoomSession,
  saveProfile,
  type PlayerCustomProfile,
} from './game/profile';
import {
  useOnlineGameEngine,
  usePracticeGameEngine,
} from './game/useGameEngine';

type SessionState =
  | { mode: 'landing' }
  | {
      mode: 'online';
      roomCode: string;
      myUid: string;
      isCreator: boolean;
      joinedAt: number;
    }
  | { mode: 'practice' };

const OnlineSession: React.FC<{
  roomCode: string;
  myUid: string;
  isCreator: boolean;
  joinedAt: number;
  initialProfile: PlayerCustomProfile;
  onProfilePersisted: (next: PlayerCustomProfile) => void;
  onLeaveSession: () => void;
}> = ({
  roomCode,
  myUid,
  isCreator,
  joinedAt,
  initialProfile,
  onProfilePersisted,
  onLeaveSession,
}) => {
  const engine = useOnlineGameEngine(
    roomCode,
    myUid,
    isCreator,
    joinedAt,
    initialProfile,
    onProfilePersisted,
    onLeaveSession
  );
  return <GameShell engine={engine} />;
};

const PracticeSession: React.FC<{
  initialProfile: PlayerCustomProfile;
  onProfilePersisted: (next: PlayerCustomProfile) => void;
  onLeaveSession: () => void;
}> = ({ initialProfile, onProfilePersisted, onLeaveSession }) => {
  const engine = usePracticeGameEngine(
    initialProfile,
    onProfilePersisted,
    onLeaveSession
  );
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
  const [rejoiningRoom, setRejoiningRoom] = useState<string | null>(() => {
    if (!auth || hasPendingCreateRoom()) return null;
    const saved = loadActiveRoomSession();
    const urlCode = readInviteRoomCodeFromUrl();
    if (saved && (!urlCode || urlCode === saved.roomCode)) {
      return saved.roomCode;
    }
    return null;
  });
  const [connectError, setConnectError] = useState<string | null>(null);

  const profileRef = useRef(profile);
  const autoRejoinCheckedRef = useRef(false);

  useEffect(() => {
    profileRef.current = profile;
  }, [profile]);

  const handleChangeProfile = useCallback((next: PlayerCustomProfile) => {
    setProfile(next);
    saveProfile(next);
  }, []);

  const handleLeaveSession = useCallback(() => {
    clearActiveRoomSession();
    clearRoomCodeFromUrl();
    setInvitedRoomCode('');
    setRejoiningRoom(null);
    setSession({ mode: 'landing' });
  }, []);

  // Escuchar estado de sesión del anfitrión, completar redirección de Google en móvil
  // y reingresar automáticamente a la sala activa si el navegador recargó la pestaña en segundo plano.
  useEffect(() => {
    if (!auth) return;
    const authInstance = auth;
    let active = true;

    const finishCreateRoom = async (hostUid: string) => {
      const curProfile = profileRef.current;
      const finalProfile: PlayerCustomProfile = {
        ...curProfile,
        name: curProfile.name.trim() || 'Anfitrión',
      };
      setProfile(finalProfile);
      saveProfile(finalProfile);

      const roomCode = generateRoomCode(4);
      const joinedAt = Date.now();
      await createHostedRoom(roomCode, hostUid, finalProfile, joinedAt);
      saveActiveRoomSession({
        roomCode,
        isCreator: true,
        joinedAt,
        savedAt: Date.now(),
      });
      if (active) {
        setSession({
          mode: 'online',
          roomCode,
          myUid: hostUid,
          isCreator: true,
          joinedAt,
        });
      }
    };

    const unsubAuth = onAuthStateChanged(authInstance, (user) => {
      if (!active) return;
      if (isAuthorizedHostUser(user)) {
        setHostEmail(user?.email ?? null);
      } else {
        setHostEmail(null);
      }

      if (!autoRejoinCheckedRef.current && !hasPendingCreateRoom()) {
        autoRejoinCheckedRef.current = true;
        const saved = loadActiveRoomSession();
        const urlCode = readInviteRoomCodeFromUrl();

        if (saved && (!urlCode || urlCode === saved.roomCode) && user) {
          verifyRoomExists(saved.roomCode)
            .then((exists) => {
              if (!active) return;
              if (exists) {
                const stillCreator = saved.isCreator && isAuthorizedHostUser(user);
                saveActiveRoomSession({
                  ...saved,
                  isCreator: stillCreator,
                  savedAt: Date.now(),
                });
                setSession({
                  mode: 'online',
                  roomCode: saved.roomCode,
                  myUid: user.uid,
                  isCreator: stillCreator,
                  joinedAt: saved.joinedAt,
                });
              } else {
                clearActiveRoomSession();
                clearRoomCodeFromUrl();
              }
            })
            .catch(() => {
              // si hay fallo temporal de red, dejar en landing para reintento manual
            })
            .finally(() => {
              if (active) setRejoiningRoom(null);
            });
        } else {
          setRejoiningRoom(null);
        }
      }
    });

    if (hasPendingCreateRoom()) {
      resolveHostRedirectResult()
        .then(async (redirectUser) => {
          const user = redirectUser ?? authInstance.currentUser;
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

      const roomCode = generateRoomCode(4);
      const joinedAt = Date.now();
      await createHostedRoom(roomCode, user.uid, finalProfile, joinedAt);
      saveActiveRoomSession({
        roomCode,
        isCreator: true,
        joinedAt,
        savedAt: Date.now(),
      });

      setSession({
        mode: 'online',
        roomCode,
        myUid: user.uid,
        isCreator: true,
        joinedAt,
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

      const prevSaved = loadActiveRoomSession();
      const joinedAt =
        prevSaved && prevSaved.roomCode === cleanCode
          ? prevSaved.joinedAt
          : Date.now();
      const isCreator =
        Boolean(prevSaved && prevSaved.roomCode === cleanCode && prevSaved.isCreator) &&
        isAuthorizedHostUser(user);

      saveActiveRoomSession({
        roomCode: cleanCode,
        isCreator,
        joinedAt,
        savedAt: Date.now(),
      });

      setSession({
        mode: 'online',
        roomCode: cleanCode,
        myUid: user.uid,
        isCreator,
        joinedAt,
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
        joinedAt={session.joinedAt}
        initialProfile={profile}
        onProfilePersisted={handleChangeProfile}
        onLeaveSession={handleLeaveSession}
      />
    );
  }

  if (session.mode === 'practice') {
    return (
      <PracticeSession
        initialProfile={profile}
        onProfilePersisted={handleChangeProfile}
        onLeaveSession={handleLeaveSession}
      />
    );
  }

  if (rejoiningRoom) {
    return (
      <div className="landing-page">
        <div className="landing-card" style={{ maxWidth: 420, textAlign: 'center' }}>
          <div className="landing-body">
            <img src="/logo.webp" alt="Loyolas" className="landing-logo" />
            <p className="landing-subtitle" style={{ marginTop: 12 }}>
              Reconectando con la sala <strong className="mono">{rejoiningRoom}</strong>…
            </p>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              style={{ marginTop: 14 }}
              onClick={handleLeaveSession}
            >
              Cancelar y volver al inicio
            </button>
          </div>
        </div>
      </div>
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
