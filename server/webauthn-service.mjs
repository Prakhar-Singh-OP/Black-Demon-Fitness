import { createHash, randomUUID } from "node:crypto";
import {
  generateRegistrationOptions,
  verifyRegistrationResponse,
  generateAuthenticationOptions,
  verifyAuthenticationResponse,
} from "@simplewebauthn/server";

const CHALLENGE_TTL_MS = 5 * 60 * 1000;

function hashChallenge(challenge) {
  return createHash("sha256").update(String(challenge)).digest("hex");
}

function resolveRp(requestOriginUrl) {
  const originUrl = new URL(process.env.WEBAUTHN_ORIGIN || requestOriginUrl);
  const rpID = (process.env.WEBAUTHN_RP_ID || originUrl.hostname).trim();
  const rpName = (process.env.WEBAUTHN_RP_NAME || "Black Demon Fitness").trim();
  return { rpName, rpID, origin: originUrl.origin };
}

export function createWebAuthnService({ database }) {
  async function createRegistrationOptions({ user, gymName, originUrl }) {
    const { rpName, rpID } = resolveRp(originUrl);
    const existing = await database.prepare(
      "SELECT credential_id, transports FROM webauthn_credentials WHERE user_id=? AND revoked_at IS NULL",
    ).all(user.id);

    const options = await generateRegistrationOptions({
      rpName: gymName || rpName,
      rpID,
      userName: user.email,
      userDisplayName: user.name,
      userID: Buffer.from(user.id, "utf8"),
      attestationType: "none",
      authenticatorSelection: {
        residentKey: "preferred",
        userVerification: "preferred",
      },
      excludeCredentials: existing.map((cred) => ({
        id: cred.credential_id,
        transports: cred.transports ? JSON.parse(cred.transports) : undefined,
      })),
      timeout: CHALLENGE_TTL_MS,
    });

    await database.prepare("DELETE FROM webauthn_challenges WHERE expires_at<=?").run(Date.now());
    await database.prepare(
      "INSERT INTO webauthn_challenges(challenge_hash,user_id,gym_id,purpose,expires_at,created_at) VALUES(?,?,?,?,?,?)",
    ).run(
      hashChallenge(options.challenge),
      user.id,
      user.gym_id,
      "register",
      Date.now() + CHALLENGE_TTL_MS,
      new Date().toISOString(),
    );

    return options;
  }

  async function verifyRegistration({ user, responseBody, deviceName, originUrl }) {
    const { rpID, origin } = resolveRp(originUrl);
    let clientData;
    try {
      const json = Buffer.from(responseBody?.response?.clientDataJSON || "", "base64url").toString("utf8");
      clientData = JSON.parse(json);
    } catch {
      throw Object.assign(new Error("Invalid passkey registration payload."), { status: 400 });
    }
    const challengeHash = hashChallenge(clientData.challenge);
    const record = await database.prepare(
      "SELECT * FROM webauthn_challenges WHERE challenge_hash=? AND user_id=? AND purpose='register' AND expires_at>?",
    ).get(challengeHash, user.id, Date.now());
    if (!record) {
      throw Object.assign(new Error("Passkey registration challenge expired or invalid. Please try again."), { status: 400 });
    }
    await database.prepare("DELETE FROM webauthn_challenges WHERE challenge_hash=?").run(challengeHash);

    const verification = await verifyRegistrationResponse({
      response: responseBody,
      expectedChallenge: clientData.challenge,
      expectedOrigin: origin,
      expectedRPID: rpID,
      requireUserVerification: false,
    });
    if (!verification.verified || !verification.registrationInfo) {
      throw Object.assign(new Error("Passkey could not be verified."), { status: 400 });
    }

    const { credential, credentialDeviceType, credentialBackedUp } = verification.registrationInfo;
    const credId = credential.id;
    const publicKeyBase64 = Buffer.from(credential.publicKey).toString("base64");
    const transports = Array.isArray(responseBody?.response?.transports) ? responseBody.response.transports : [];
    const safeName = String(deviceName || "Passkey device").trim().slice(0, 80) || "Passkey device";
    const now = new Date().toISOString();

    await database.prepare(`
      INSERT INTO webauthn_credentials(
        credential_id,user_id,gym_id,public_key,counter,transports,device_name,device_type,backed_up,created_at
      ) VALUES(?,?,?,?,?,?,?,?,?,?)
    `).run(
      credId,
      user.id,
      user.gym_id,
      publicKeyBase64,
      Number(credential.counter || 0),
      JSON.stringify(transports),
      safeName,
      credentialDeviceType || "singleDevice",
      credentialBackedUp ? 1 : 0,
      now,
    );

    return {
      credentialId: credId,
      deviceName: safeName,
      deviceType: credentialDeviceType || "singleDevice",
      backedUp: Boolean(credentialBackedUp),
      createdAt: now,
    };
  }

  async function createLoginOptions({ email, originUrl }) {
    const { rpID } = resolveRp(originUrl);
    let allowCredentials = [];
    let userId = null;
    let gymId = null;
    if (email && typeof email === "string") {
      const user = await database.prepare(
        "SELECT id, gym_id FROM users WHERE email=? AND active=1 ORDER BY created_at LIMIT 1",
      ).get(email.trim().toLowerCase());
      if (user) {
        userId = user.id;
        gymId = user.gym_id;
        const creds = await database.prepare(
          "SELECT credential_id, transports FROM webauthn_credentials WHERE user_id=? AND revoked_at IS NULL",
        ).all(user.id);
        allowCredentials = creds.map((cred) => ({
          id: cred.credential_id,
          transports: cred.transports ? JSON.parse(cred.transports) : undefined,
        }));
      }
    }

    const options = await generateAuthenticationOptions({
      rpID,
      userVerification: "preferred",
      allowCredentials: allowCredentials.length ? allowCredentials : undefined,
      timeout: CHALLENGE_TTL_MS,
    });

    await database.prepare("DELETE FROM webauthn_challenges WHERE expires_at<=?").run(Date.now());
    await database.prepare(
      "INSERT INTO webauthn_challenges(challenge_hash,user_id,gym_id,purpose,expires_at,created_at) VALUES(?,?,?,?,?,?)",
    ).run(
      hashChallenge(options.challenge),
      userId,
      gymId,
      "authenticate",
      Date.now() + CHALLENGE_TTL_MS,
      new Date().toISOString(),
    );

    return options;
  }

  async function verifyLogin({ responseBody, originUrl }) {
    const { rpID, origin } = resolveRp(originUrl);
    let clientData;
    try {
      const json = Buffer.from(responseBody?.response?.clientDataJSON || "", "base64url").toString("utf8");
      clientData = JSON.parse(json);
    } catch {
      throw Object.assign(new Error("Invalid passkey authentication payload."), { status: 400 });
    }
    const challengeHash = hashChallenge(clientData.challenge);
    const challengeRecord = await database.prepare(
      "SELECT * FROM webauthn_challenges WHERE challenge_hash=? AND purpose='authenticate' AND expires_at>?",
    ).get(challengeHash, Date.now());
    if (!challengeRecord) {
      throw Object.assign(new Error("Passkey sign-in challenge expired or invalid. Try again."), { status: 400 });
    }
    await database.prepare("DELETE FROM webauthn_challenges WHERE challenge_hash=?").run(challengeHash);

    const credId = String(responseBody?.id || "");
    if (!credId) throw Object.assign(new Error("Missing passkey credential ID."), { status: 400 });

    const storedCred = await database.prepare(
      "SELECT * FROM webauthn_credentials WHERE credential_id=? AND revoked_at IS NULL",
    ).get(credId);
    if (!storedCred) {
      throw Object.assign(new Error("This passkey is not registered or has been revoked."), { status: 401 });
    }
    if (challengeRecord.user_id && challengeRecord.user_id !== storedCred.user_id) {
      throw Object.assign(new Error("This passkey does not match the requested account."), { status: 401 });
    }

    const user = await database.prepare(
      "SELECT u.*, g.name AS gym_name FROM users u JOIN gyms g ON g.id=u.gym_id WHERE u.id=? AND u.active=1",
    ).get(storedCred.user_id);
    if (!user) {
      throw Object.assign(new Error("The account associated with this passkey is inactive."), { status: 403 });
    }

    const verification = await verifyAuthenticationResponse({
      response: responseBody,
      expectedChallenge: clientData.challenge,
      expectedOrigin: origin,
      expectedRPID: rpID,
      credential: {
        id: storedCred.credential_id,
        publicKey: new Uint8Array(Buffer.from(storedCred.public_key, "base64")),
        counter: Number(storedCred.counter || 0),
        transports: storedCred.transports ? JSON.parse(storedCred.transports) : undefined,
      },
      requireUserVerification: false,
    });
    if (!verification.verified) {
      throw Object.assign(new Error("Passkey signature verification failed."), { status: 401 });
    }

    await database.prepare(
      "UPDATE webauthn_credentials SET counter=?, last_used_at=? WHERE credential_id=?",
    ).run(Number(verification.authenticationInfo.newCounter || 0), new Date().toISOString(), credId);

    return { user, credentialName: storedCred.device_name, id: randomUUID() };
  }

  async function listCredentials(userId) {
    const rows = await database.prepare(
      "SELECT credential_id, device_name, device_type, backed_up, created_at, last_used_at, revoked_at FROM webauthn_credentials WHERE user_id=? ORDER BY created_at DESC",
    ).all(userId);
    return rows.map((row) => ({
      id: row.credential_id,
      deviceName: row.device_name,
      deviceType: row.device_type || "singleDevice",
      backedUp: row.backed_up === 1,
      createdAt: row.created_at,
      lastUsedAt: row.last_used_at,
      revokedAt: row.revoked_at,
    }));
  }

  async function revokeCredential(userId, credentialId) {
    const result = await database.prepare(
      "UPDATE webauthn_credentials SET revoked_at=? WHERE credential_id=? AND user_id=? AND revoked_at IS NULL",
    ).run(new Date().toISOString(), credentialId, userId);
    return Number(result.changes) === 1;
  }

  return {
    createRegistrationOptions,
    verifyRegistration,
    createLoginOptions,
    verifyLogin,
    listCredentials,
    revokeCredential,
  };
}
