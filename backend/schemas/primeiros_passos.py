"""Contrato dos primeiros passos (GET /primeiros-passos)."""

from typing import Optional

from pydantic import BaseModel


class AcaoPassoOut(BaseModel):
    rotulo: str
    #: "nova-task" abre a gaveta; o resto e rota da tela ("/time").
    destino: str


class PassoOut(BaseModel):
    id: str
    titulo: str
    feito: bool
    texto: str
    acao: Optional[AcaoPassoOut] = None


class PrimeirosPassosOut(BaseModel):
    passos: list[PassoOut]
    feitos: int
    total: int
