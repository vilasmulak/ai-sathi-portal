"""Trusted project owner only. Requires firebase-admin and Application Default Credentials.
Run outside the web server after merging the subscription rules. Never put keys in Git."""
from firebase_admin import auth, firestore, initialize_app

def provision(email):
    app=initialize_app(options={'projectId':'ai-sathi-portal'})
    user=auth.get_user_by_email(email,app=app)
    if user.disabled or not user.email_verified or user.email.lower()!=email.lower():
        raise ValueError('Active verified account required')
    db=firestore.client(app=app)
    db.collection('pmPoshanAdmins').document(user.uid).create({'email':user.email})
    print('PM POSHAN administrator assigned')

if __name__=='__main__':
    provision(input('Verified owner email: ').strip())
