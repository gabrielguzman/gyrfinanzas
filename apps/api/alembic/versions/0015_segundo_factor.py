"""Segundo factor TOTP e intentos persistentes de desafíos de acceso."""
from alembic import op, context
import sqlalchemy as sa
revision = '0015'
down_revision = '0014'
branch_labels = None
depends_on = None


def upgrade():
    if context.config.attributes.get('tenant_schema', 'public') != 'public':
        return
    existentes={c["name"] for c in sa.inspect(op.get_bind()).get_columns("auth_usuario")}
    for name, typ, default in [('totp_secret', sa.String(255), "''"), ('totp_enabled', sa.Boolean(), 'false'), ('totp_last_counter', sa.BigInteger(), '-1'), ('totp_recovery', sa.Text(), "''")]:
        if name not in existentes:
            op.add_column('auth_usuario', sa.Column(name, typ, nullable=False, server_default=sa.text(default)))
    if 'intentos' not in {c['name'] for c in sa.inspect(op.get_bind()).get_columns('auth_token')}:
        op.add_column('auth_token', sa.Column('intentos', sa.Integer(), nullable=False, server_default=sa.text('0')))


def downgrade():
    if context.config.attributes.get('tenant_schema', 'public') != 'public':
        return
    op.drop_column('auth_token', 'intentos')
    for name in ['totp_recovery','totp_last_counter','totp_enabled','totp_secret']:
        op.drop_column('auth_usuario', name)
