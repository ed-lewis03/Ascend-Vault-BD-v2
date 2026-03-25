"""Fernet encryption for GitHub PATs."""

from cryptography.fernet import Fernet

from app.config import VAULT_FERNET_KEY

_fernet = Fernet(VAULT_FERNET_KEY.encode()) if VAULT_FERNET_KEY else None


def encrypt_pat(plaintext: str) -> str:
    if not _fernet:
        raise RuntimeError("VAULT_FERNET_KEY not configured")
    return _fernet.encrypt(plaintext.encode()).decode()


def decrypt_pat(ciphertext: str) -> str:
    if not _fernet:
        raise RuntimeError("VAULT_FERNET_KEY not configured")
    return _fernet.decrypt(ciphertext.encode()).decode()
