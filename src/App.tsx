import React, { useCallback, useEffect, useRef, useState } from 'react';
import { insertCoin } from 'playroomkit';
import { GameShell } from './components/GameShell';
import { LandingScreen } from './components/LandingScreen';
import {
  usePlayroomGameEngine,
  usePracticeGameEngine,
} from './game/useGameEngine';

type SessionMode = 'landing' | 'playroom' | 'practice';

const PlayroomSession: React.FC = () => {
  const engine = usePlayroomGameEngine();
  return <GameShell engine={engine} />;
};

const PracticeSession: React.FC<{ playerName: string }> = ({ playerName }) => {
  const engine = usePracticeGameEngine(playerName);
  return <GameShell engine={engine} />;
};

export function App() {
  const hasInviteHash =
    typeof window !== 'undefined' && window.location.hash.includes('r=');

  const [sessionMode, setSessionMode] = useState<SessionMode>('landing');
  const [practiceName, setPracticeName] = useState('Tú');
  const [connecting, setConnecting] = useState(hasInviteHash);
  const [connectError, setConnectError] = useState<string | null>(null);
  const coinStartedRef = useRef(false);

  const launchPlayroom = useCallback(async () => {
    if (coinStartedRef.current) return;
    coinStartedRef.current = true;
    setConnecting(true);
    setConnectError(null);

    try {
      await insertCoin({
        maxPlayersPerRoom: 10,
      });
      setSessionMode('playroom');
    } catch (err) {
      coinStartedRef.current = false;
      setConnectError(
        err instanceof Error
          ? `No se pudo conectar con Playroom: ${err.message}. Puedes reintentar o jugar sin conexión contra Bots.`
          : 'No se pudo conectar con Playroom. Revisa tu conexión o prueba el modo Práctica contra Bots.'
      );
    } finally {
      setConnecting(false);
    }
  }, []);

  // Si el usuario abre un enlace de invitación de Playroom (#r=XXXX), entra directo
  useEffect(() => {
    if (!hasInviteHash || coinStartedRef.current) return;
    coinStartedRef.current = true;
    insertCoin({ maxPlayersPerRoom: 10 })
      .then(() => {
        setSessionMode('playroom');
      })
      .catch((err) => {
        coinStartedRef.current = false;
        setConnectError(
          err instanceof Error
            ? `No se pudo conectar con Playroom: ${err.message}. Puedes reintentar o jugar sin conexión contra Bots.`
            : 'No se pudo conectar con Playroom. Revisa tu conexión o prueba el modo Práctica contra Bots.'
        );
      })
      .finally(() => {
        setConnecting(false);
      });
  }, [hasInviteHash]);

  if (sessionMode === 'playroom') {
    return <PlayroomSession />;
  }

  if (sessionMode === 'practice') {
    return <PracticeSession playerName={practiceName} />;
  }

  return (
    <LandingScreen
      connecting={connecting}
      connectError={connectError}
      onPlayOnline={launchPlayroom}
      onPlayPractice={(name) => {
        setPracticeName(name);
        setSessionMode('practice');
      }}
    />
  );
}

export default App;
