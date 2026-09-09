import { useAutenticacion } from '../contextos/ContextoAutenticacion'
import { usePublicaciones } from '../funciones/usePublicaciones'
import { BarraNavegacion } from '../componentes/comunes/BarraNavegacion'
import { Publicacion } from '../componentes/publicaciones/Publicacion'
import './EstilosInicio.css'

export function Inicio() {
  const { usuario } = useAutenticacion()
  const { publicaciones, cargando, error } = usePublicaciones()

  if (cargando) {
    return (
      <div className="inicio">
        <BarraNavegacion />
        <div className="contenedor-cargando">
          <p>Cargando publicaciones...</p>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="inicio">
        <BarraNavegacion />
        <div className="contenedor-error">
          <p>Error al cargar las publicaciones: {error}</p>
        </div>
      </div>
    )
  }

  return (
    <div className="inicio">
      <BarraNavegacion />
      <div className="muro">
        {publicaciones.length === 0 ? (
          <div className="muro-vacio">
            <p>📸 No hay publicaciones aún</p>
            <p style={{ fontSize: '14px', marginTop: '10px', color: '#8e8e8e' }}>
              Sigue a otros usuarios para ver sus publicaciones
            </p>
          </div>
        ) : (
          publicaciones.map((publicacion) => (
            <Publicacion key={publicacion.id_publicacion} publicacion={publicacion} />
          ))
        )}
      </div>
    </div>
  )
}