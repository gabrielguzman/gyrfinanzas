"""TOTP estándar: secreto cifrado, códigos de rescate de un uso y antirrepetición."""
import base64
import hashlib
import hmac
import json
import secrets
import struct
import time
from urllib.parse import quote, urlencode
from cryptography.fernet import Fernet
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field
from sqlalchemy import delete, select
from app import accounts, auth
from app.accounts_models import Usuario, TokenAcceso
from app.config import settings

router = APIRouter(prefix='/auth', tags=['seguridad'])


def cifrador():
    if not settings.totp_key:
        raise HTTPException(503, 'La verificación en dos pasos aún no está configurada.')
    return Fernet(settings.totp_key.encode())


def codigo(secret, counter):
    raw = hmac.new(base64.b32decode(secret), struct.pack('>Q',counter),hashlib.sha1).digest()
    off=raw[-1]&15
    return str((struct.unpack('>I',raw[off:off+4])[0]&0x7fffffff)%1000000).zfill(6)


def comprobar(u, valor, ahora=None):
    valor=valor.strip().replace(' ','').replace('-','').lower()
    hashes=json.loads(u.totp_recovery or '[]')
    digest=accounts.digest('rescate:'+valor)
    if len(valor)==16 and digest in hashes:
        hashes.remove(digest);u.totp_recovery=json.dumps(hashes)
        return True
    if len(valor)!=6 or not valor.isdigit(): return False
    secret=cifrador().decrypt(u.totp_secret.encode()).decode()
    counter=int((time.time() if ahora is None else ahora)//30)
    for c in [counter,counter-1,counter+1]:
        if c>u.totp_last_counter and hmac.compare_digest(codigo(secret,c),valor):
            u.totp_last_counter=c
            return True
    return False


def propio(request,db):
    accounts.habilitado()
    u=getattr(request.state,'usuario',None)
    if not u: raise HTTPException(401,'Iniciá sesión')
    return db.scalar(select(Usuario).where(Usuario.id==u.id).with_for_update())


class PasswordIn(BaseModel):
    actual: str=Field(min_length=1,max_length=200)

class ConfirmarIn(BaseModel):
    codigo: str=Field(min_length=6,max_length=40)

class DesactivarIn(PasswordIn,ConfirmarIn): pass

class LoginIn(ConfirmarIn):
    desafio: str=Field(min_length=32,max_length=200)


@router.get('/2fa')
def estado(request:Request,db=Depends(accounts.auth_db)):
    u=propio(request,db)
    return {'habilitada':u.totp_enabled,'disponible':bool(settings.totp_key)}


@router.post('/2fa/preparar')
def preparar(datos:PasswordIn,request:Request,db=Depends(accounts.auth_db)):
    u=propio(request,db)
    auth.limitar('2fa-config:'+str(u.id),5,900)
    if u.totp_enabled: raise HTTPException(409,'La verificación ya está activada.')
    if not auth.verificar(datos.actual,u.password_hash): raise HTTPException(401,'La contraseña actual no es correcta')
    secret=base64.b32encode(secrets.token_bytes(20)).decode()
    u.totp_secret=cifrador().encrypt(secret.encode()).decode();u.totp_last_counter=-1
    db.commit()
    uri='otpauth://totp/'+quote('gyrfinanzas:'+u.email,safe='')+'?'+urlencode({'secret':secret,'issuer':'gyrfinanzas','algorithm':'SHA1','digits':6,'period':30})
    return {'secreto':secret,'uri':uri}


@router.post('/2fa/confirmar')
def confirmar(datos:ConfirmarIn,request:Request,db=Depends(accounts.auth_db)):
    u=propio(request,db)
    auth.limitar('2fa-config:'+str(u.id),5,900)
    if u.totp_enabled or not u.totp_secret: raise HTTPException(400,'Primero prepará la configuración.')
    if not comprobar(u,datos.codigo): raise HTTPException(400,'El código no es válido. Revisá la hora del dispositivo.')
    codes=[secrets.token_hex(8) for _ in range(10)]
    u.totp_enabled=True;u.totp_recovery=json.dumps([accounts.digest('rescate:'+c) for c in codes])
    db.execute(delete(TokenAcceso).where(TokenAcceso.usuario_id==u.id))
    db.commit()
    return {'ok':True,'codigos_rescate':codes,'sesiones_cerradas':True}


@router.post('/2fa/desactivar')
def desactivar(datos:DesactivarIn,request:Request,db=Depends(accounts.auth_db)):
    u=propio(request,db)
    auth.limitar('2fa-config:'+str(u.id),5,900)
    if not u.totp_enabled or not auth.verificar(datos.actual,u.password_hash) or not comprobar(u,datos.codigo):
        raise HTTPException(400,'Contraseña o código incorrectos.')
    u.totp_enabled=False;u.totp_secret='';u.totp_recovery='';u.totp_last_counter=-1
    db.execute(delete(TokenAcceso).where(TokenAcceso.usuario_id==u.id));db.commit()
    return {'ok':True,'sesiones_cerradas':True}


@router.post('/login-2fa')
def login(datos:LoginIn,request:Request,response:Response,db=Depends(accounts.auth_db)):
    accounts.habilitado()
    auth.limitar('2fa-ip:'+auth._ip(request),20,900)
    t=db.scalar(select(TokenAcceso).where(TokenAcceso.hash==accounts.digest(datos.desafio)).with_for_update())
    if not t or t.proposito!='login-2fa' or not accounts.vigente(t) or t.intentos>=5:
        raise HTTPException(400,'El intento venció. Volvé a iniciar sesión.')
    u=db.scalar(select(Usuario).where(Usuario.id==t.usuario_id).with_for_update())
    if not u or not u.activo or not u.totp_enabled:
        raise HTTPException(400,'Volvé a iniciar sesión.')
    t.intentos+=1
    if not comprobar(u,datos.codigo):
        if t.intentos>=5: t.usado=True
        db.commit()
        raise HTTPException(400,'Código incorrecto o ya utilizado.')
    t.usado=True
    return accounts.iniciar_sesion(db,u,response)
