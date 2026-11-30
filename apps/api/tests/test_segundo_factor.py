import base64
import time
import pytest
from cryptography.fernet import Fernet
from fastapi.testclient import TestClient
from sqlalchemy import create_engine,select
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool
from app import accounts,auth,db as dbmod,segundo_factor as sf
from app.accounts_models import AuthBase,Usuario,TokenAcceso
from app.config import settings
from app.main import app

PASSWORD='una contraseña de prueba extensa'

@pytest.fixture()
def factor(monkeypatch):
    engine=create_engine('sqlite://',connect_args={'check_same_thread':False},poolclass=StaticPool)
    AuthBase.metadata.create_all(engine)
    factory=sessionmaker(bind=engine,expire_on_commit=False)
    monkeypatch.setattr(accounts,'SessionLocal',factory);monkeypatch.setattr(dbmod,'SessionLocal',factory)
    for k,v in dict(usuarios_habilitados=True,cookie_secure=False,totp_key=Fernet.generate_key().decode(),avisos_activos=False).items():monkeypatch.setattr(settings,k,v)
    auth._fallos.clear()
    with factory() as db:
        db.add(Usuario(email='factor@example.com',nombre='Prueba',esquema='public',activo=True,password_hash=auth.generar_hash(PASSWORD)));db.commit()
    with TestClient(app) as c:
        assert c.post('/auth/login',json={'email':'factor@example.com','password':PASSWORD}).status_code==200
        yield c,factory


def test_vector_totp_rfc6238():
    secret=base64.b32encode(b'12345678901234567890').decode()
    assert sf.codigo(secret,1)=='287082'


def habilitar(c):
    p=c.post('/auth/2fa/preparar',json={'actual':PASSWORD});assert p.status_code==200
    secret=p.json()['secreto']
    codigo=sf.codigo(secret,int(time.time()//30))
    r=c.post('/auth/2fa/confirmar',json={'codigo':codigo});assert r.status_code==200,r.text
    return secret,r.json()['codigos_rescate']


def desafio(c):
    c.cookies.clear()
    r=c.post('/auth/login',json={'email':'factor@example.com','password':PASSWORD})
    assert r.json()['requiere_codigo'] and accounts.COOKIE not in c.cookies
    assert c.get('/auth/estado').json()['ok'] is False
    return r.json()['desafio']


def test_totp_cifra_secreto_revoca_sesion_y_rescate_es_de_un_uso(factor):
    c,factory=factor
    secret,rescates=habilitar(c)
    assert c.get('/auth/estado').json()['ok'] is False
    with factory() as db:
        u=db.scalar(select(Usuario));assert secret not in u.totp_secret
        assert rescates[0] not in u.totp_recovery
    token=desafio(c)
    r=c.post('/auth/login-2fa',json={'desafio':token,'codigo':rescates[0]})
    assert r.status_code==200 and accounts.COOKIE in c.cookies
    token=desafio(c)
    assert c.post('/auth/login-2fa',json={'desafio':token,'codigo':rescates[0]}).status_code==400
    assert c.post('/auth/login-2fa',json={'desafio':token,'codigo':rescates[1]}).status_code==200
    assert c.post('/auth/2fa/desactivar',json={'actual':PASSWORD,'codigo':rescates[2]}).status_code==200
    assert not c.get('/auth/estado').json()['ok']


def test_codigo_no_repetible_y_desafio_bloquea_cinco_intentos(factor,monkeypatch):
    c,factory=factor
    secret,_=habilitar(c)
    ahora=time.time()+60
    monkeypatch.setattr(sf.time,'time',lambda:ahora)
    token=desafio(c);code=sf.codigo(secret,int(ahora//30))
    assert c.post('/auth/login-2fa',json={'desafio':token,'codigo':code}).status_code==200
    token=desafio(c)
    assert c.post('/auth/login-2fa',json={'desafio':token,'codigo':code}).status_code==400
    for _ in range(4):assert c.post('/auth/login-2fa',json={'desafio':token,'codigo':'xxxxxx'}).status_code==400
    with factory() as db:
        t=db.get(TokenAcceso,accounts.digest(token));assert t.usado and t.intentos==5


def test_setup_requiere_sesion_password_y_protege_ya_habilitada(factor):
    c,_=factor
    assert c.post('/auth/2fa/preparar',json={'actual':'incorrecta'}).status_code==401
    secret,rescates=habilitar(c)
    token=desafio(c)
    c.post('/auth/login-2fa',json={'desafio':token,'codigo':rescates[0]}).raise_for_status()
    assert c.post('/auth/2fa/preparar',json={'actual':PASSWORD}).status_code==409
    assert c.post('/auth/2fa/desactivar',json={'actual':PASSWORD,'codigo':'xxxxxx'}).status_code==400
