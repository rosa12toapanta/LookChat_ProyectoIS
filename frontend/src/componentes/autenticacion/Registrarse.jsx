import { useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { useAutenticacion } from '../../contextos/ContextoAutenticacion'
import './EstilosAutenticacion.css'

export function Registrarse() {
  const [formulario, setFormulario] = useState({
    correo: '',
    contrasena: '',
    nombreUsuario: '',
    nombreCompleto: ''
  })
  const [error, setError] = useState('')
  const [mensajeExito, setMensajeExito] = useState('')
  const [cargando, setCargando] = useState(false)
  const [verContrasena, setVerContrasena] = useState(false)
  const [registroExitoso, setRegistroExitoso] = useState(false)
  
  const { registrar } = useAutenticacion()
  const navegar = useNavigate()

  const manejarCambio = (e) => {
    setFormulario({
      ...formulario,
      [e.target.name]: e.target.value
    })
  }

  const manejarEnvio = async (e) => {
    e.preventDefault()
    setError('')
    setMensajeExito('')
    setRegistroExitoso(false)
    setCargando(true)

    const { correo, contrasena, nombreUsuario, nombreCompleto } = formulario

    // ========== VALIDACIONES ==========
    if (contrasena.length < 6) {
      setError('🔒 La contraseña debe tener al menos 6 caracteres')
      setCargando(false)
      return
    }

    if (!nombreUsuario.match(/^[a-zA-Z0-9._]+$/)) {
      setError('👤 El nombre de usuario solo puede contener letras, números, . y _')
      setCargando(false)
      return
    }

    if (nombreUsuario.length < 3) {
      setError('👤 El nombre de usuario debe tener al menos 3 caracteres')
      setCargando(false)
      return
    }

    if (nombreUsuario.length > 30) {
      setError('👤 El nombre de usuario no puede tener más de 30 caracteres')
      setCargando(false)
      return
    }

    if (!correo.includes('@') || !correo.includes('.')) {
      setError('📧 Ingresa un correo electrónico válido')
      setCargando(false)
      return
    }

    try {
      const { data, error } = await registrar(
        correo, 
        contrasena, 
        nombreUsuario, 
        nombreCompleto || null
      )
      
      if (error) {
        if (error.message.includes('User already registered')) {
          throw new Error('📧 Este correo ya está registrado. Por favor inicia sesión.')
        }
        throw error
      }
      
      // ✅ REGISTRO EXITOSO
      setRegistroExitoso(true)
      setMensajeExito(
        '✅ ¡Registro exitoso! Te hemos enviado un correo de confirmación. ' +
        'Revisa tu bandeja de entrada y haz clic en el enlace para activar tu cuenta.'
      )
      
      // Limpiar el formulario
      setFormulario({
        correo: '',
        contrasena: '',
        nombreUsuario: '',
        nombreCompleto: ''
      })
      
    } catch (error) {
      setError(error.message)
    } finally {
      setCargando(false)
    }
  }

  return (
    <div className="contenedor-autenticacion">
      <div className="tarjeta-autenticacion">
        <div className="cabecera-autenticacion">
          <h1>📸 LookChat</h1>
          <p>Regístrate para comenzar</p>
        </div>

        <form onSubmit={manejarEnvio} className="formulario-autenticacion">
          {error && <div className="error-autenticacion">{error}</div>}
          {mensajeExito && <div className="mensaje-exito">{mensajeExito}</div>}

          <fieldset disabled={registroExitoso} style={{ border: 'none', padding: 0, margin: 0 }}>
            {/* Correo */}
            <div className="grupo-formulario">
              <input
                type="email"
                name="correo"
                placeholder="Correo electrónico"
                value={formulario.correo}
                onChange={manejarCambio}
                required
                disabled={cargando || registroExitoso}
              />
            </div>

            {/* Contraseña CON BOTÓN OJO */}
            <div className="grupo-formulario grupo-formulario-contrasena">
              <input
                type={verContrasena ? 'text' : 'password'}
                name="contrasena"
                placeholder="Contraseña (mínimo 6 caracteres)"
                value={formulario.contrasena}
                onChange={manejarCambio}
                required
                disabled={cargando || registroExitoso}
                minLength="6"
              />
              <button
                type="button"
                className="boton-ver-contrasena"
                onClick={() => setVerContrasena(!verContrasena)}
                tabIndex="-1"
                disabled={registroExitoso}
              >
                {verContrasena ? '🙈' : '👁️'}
              </button>
            </div>

            {/* Nombre de usuario */}
            <div className="grupo-formulario">
              <input
                type="text"
                name="nombreUsuario"
                placeholder="Nombre de usuario"
                value={formulario.nombreUsuario}
                onChange={manejarCambio}
                required
                disabled={cargando || registroExitoso}
              />
            </div>

            {/* Nombre completo (opcional) */}
            <div className="grupo-formulario">
              <input
                type="text"
                name="nombreCompleto"
                placeholder="Nombre completo (opcional)"
                value={formulario.nombreCompleto}
                onChange={manejarCambio}
                disabled={cargando || registroExitoso}
              />
            </div>

            <button 
              type="submit" 
              className="boton-autenticacion" 
              disabled={cargando || registroExitoso}
            >
              {cargando ? 'Registrando...' : 'Registrarse'}
            </button>
          </fieldset>

          <div className="divisor-autenticacion">
            <span>o</span>
          </div>
        </form>

        <div className="pie-autenticacion">
          <p>
            ¿Ya tienes cuenta? <Link to="/iniciar-sesion" className="enlace-autenticacion">Inicia sesión</Link>
          </p>
        </div>
      </div>
    </div>
  )
}