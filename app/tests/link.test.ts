import { describe, it, expect } from 'vitest';
import { datosDelLink } from '../src/nube/cuenta';

describe('link de ingreso del correo', () => {
  it('lee los tokens en la web y en la app', () => {
    expect(datosDelLink('https://luzzitomas9-svg.github.io/horarios-psico/#access_token=aaa&expires_in=3600&refresh_token=bbb&token_type=bearer&type=magiclink'))
      .toEqual({ access_token: 'aaa', refresh_token: 'bbb' });
    expect(datosDelLink('psicoavance://ingreso#access_token=x1&refresh_token=y2')).toEqual({ access_token: 'x1', refresh_token: 'y2' });
  });
  it('traduce el link vencido y ignora otras direcciones', () => {
    expect(datosDelLink('https://x/#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired'))
      .toEqual({ error: 'El link venció o ya se usó. Pedí uno nuevo desde Mis datos › Cuenta.' });
    expect(datosDelLink('https://x/#calendario')).toBeNull();
  });
});
