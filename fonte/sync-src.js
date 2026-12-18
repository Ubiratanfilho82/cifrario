// Sincronização das músicas com o Firebase (login Google + Firestore)
import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signInWithRedirect, getRedirectResult,
  onAuthStateChanged, signOut, browserLocalPersistence, setPersistence, connectAuthEmulator,
  signInWithCredential } from 'firebase/auth';
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager, collection, doc,
  setDoc, onSnapshot, connectFirestoreEmulator } from 'firebase/firestore';

var app, auth, db, user = null, unsub = null;

function ok(cfg) { return cfg && cfg.apiKey && cfg.projectId; }

window.Sync = {
  available: false,
  init: function (cfg, handlers) {
    if (!ok(cfg)) return false;
    app = initializeApp(cfg);
    auth = getAuth(app);
    db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
    if (cfg.emulator) {
      // só para testes automáticos
      connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
      connectFirestoreEmulator(db, '127.0.0.1', 8080);
      this._testSignIn = function (sub, email) {
        return signInWithCredential(auth, GoogleAuthProvider.credential(JSON.stringify({ sub: sub, email: email })));
      };
    }
    this.available = true;
    setPersistence(auth, browserLocalPersistence).catch(function () {});
    getRedirectResult(auth).catch(function (e) { handlers.error && handlers.error(e); });
    onAuthStateChanged(auth, function (u) {
      user = u;
      if (unsub) { unsub(); unsub = null; }
      handlers.user(u ? { name: u.displayName, email: u.email } : null);
      if (!u) return;
      var col = collection(db, 'users', u.uid, 'songs');
      unsub = onSnapshot(col, { includeMetadataChanges: false }, function (snap) {
        var list = [];
        snap.forEach(function (d) { list.push(d.data()); });
        handlers.songs(list, snap.metadata.fromCache);
      }, function (e) { handlers.error && handlers.error(e); });
    });
    return true;
  },
  signIn: function () {
    var p = new GoogleAuthProvider();
    p.setCustomParameters({ prompt: 'select_account' });
    return signInWithPopup(auth, p).catch(function (e) {
      if (e && /popup-blocked|operation-not-supported|popup-closed-by-user/.test(e.code) && e.code !== 'auth/popup-closed-by-user') {
        return signInWithRedirect(auth, p);
      }
      throw e;
    });
  },
  signOut: function () { return signOut(auth); },
  signedIn: function () { return !!user; },
  put: function (song) {
    if (!user) return Promise.resolve();
    return setDoc(doc(db, 'users', user.uid, 'songs', song.id), song);
  }
};
