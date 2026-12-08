Rails.application.routes.draw do
  get "up", to: "health#show", as: :health

  namespace :api do
    namespace :v1 do
      post "auth/login", to: "auth#login"
      post "auth/refresh", to: "auth#refresh"
      delete "auth/logout", to: "auth#logout"

      get "me", to: "me#show"
      patch "me/password", to: "me#update_password"
      post "consent", to: "consents#create"
      post "face/enrollment", to: "face_enrollments#create"

      get "attendance", to: "attendance#index"
      post "attendance", to: "attendance#create"
    end
  end

  namespace :admin do
    resource :session, only: %i[new create destroy]

    resources :employees do
      member do
        post :reset_password
        post :reset_device
        post :reset_face
      end
    end

    resources :enrollments, only: %i[index show] do
      member do
        post :approve
        post :reject
      end
    end

    resources :sites, except: :show
    resources :work_schedules, except: :show
    resources :holidays, except: :show
    resources :absences, except: :show do
      member { get :document }
    end
    resources :timesheets, only: :index

    resources :attendance_records, only: %i[index show new create destroy] do
      member { post :approve }
    end

    # Las fotos sólo se sirven a administradores con sesión (ActiveStorage no dibuja rutas públicas).
    get "photos/attendance_records/:id", to: "photos#attendance_record", as: :attendance_record_photo
    get "photos/face_templates/:id", to: "photos#face_template", as: :face_template_photo

    root "dashboard#show"
  end

  root to: redirect("/admin")
end
