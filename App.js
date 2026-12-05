import React, { useEffect, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, ScrollView, StyleSheet, Alert, ActivityIndicator } from 'react-native';
import { onAuthStateChanged, signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { collection, getDocs, doc, updateDoc, query, orderBy, where, addDoc, serverTimestamp } from 'firebase/firestore';
import { Ionicons } from '@expo/vector-icons';
import { auth, db } from './firebase';

export default function App() {
  const [user, setUser] = useState(null);
  const [role, setRole] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      if (u) {
        const querySnapshot = await getDocs(collection(db, "users"));
        querySnapshot.forEach((doc) => {
          if (doc.id === u.uid) setRole(doc.data().role);
        });
      }
      setLoading(false);
    });
    return unsubscribe;
  }, []);

  if (loading) return <View style={s.center}><ActivityIndicator color="#fff" size="large" /></View>;
  if (!user) return <LoginScreen />;
  
  if (role !== 'admin' && role !== 'developer') {
    return (
      <View style={s.center}>
        <Ionicons name="shield-half" size={60} color="#f87171" />
        <Text style={{ color: '#f87171', fontSize: 20, fontWeight: 'bold', marginTop: 20 }}>Доступ запрещен</Text>
        <Text style={{ color: '#888', marginTop: 10, textAlign: 'center' }}>У вас нет прав администратора.</Text>
        <TouchableOpacity onPress={() => signOut(auth)} style={s.btn}>
          <Text style={s.btnText}>Выйти</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return <Dashboard role={role} currentUid={user.uid} />;
}

function LoginScreen() {
  const [email, setEmail] = useState('');
  const [pass, setPass] = useState('');

  const handleAuth = async () => {
    if (!email || !pass) return Alert.alert('Ошибка', 'Заполните все поля');
    try { await signInWithEmailAndPassword(auth, email, pass); } 
    catch (e) { Alert.alert('Ошибка', e.message); }
  };

  return (
    <View style={s.authContainer}>
      <Ionicons name="shield-checkmark" size={80} color="#fff" style={{ alignSelf: 'center', marginBottom: 20 }} />
      <Text style={s.titleLogo}>Stas Admin</Text>
      <Text style={s.subtitle}>Вход для персонала</Text>
      <TextInput style={s.input} placeholder="Почта" placeholderTextColor="#666" value={email} onChangeText={setEmail} autoCapitalize="none" />
      <TextInput style={s.input} placeholder="Пароль" placeholderTextColor="#666" value={pass} onChangeText={setPass} secureTextEntry />
      <TouchableOpacity style={s.mainBtn} onPress={handleAuth}><Text style={s.btnText}>Войти</Text></TouchableOpacity>
    </View>
  );
}

function Dashboard({ role, currentUid }) {
  const [activeTab, setActiveTab] = useState('users');

  return (
    <View style={s.container}>
      <View style={s.header}>
        <Text style={s.headerTitle}>Панель ({role.toUpperCase()})</Text>
        <TouchableOpacity onPress={() => signOut(auth)}><Ionicons name="log-out-outline" size={28} color="#f87171" /></TouchableOpacity>
      </View>
      <View style={s.tabs}>
        <TouchableOpacity style={[s.tab, activeTab === 'users' && s.activeTab]} onPress={() => setActiveTab('users')}>
          <Ionicons name="people" size={20} color={activeTab === 'users' ? '#000' : '#888'} />
          <Text style={[s.tabText, activeTab === 'users' && {color: '#000'}]}>Пользователи</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[s.tab, activeTab === 'chats' && s.activeTab]} onPress={() => setActiveTab('chats')}>
          <Ionicons name="chatbubbles" size={20} color={activeTab === 'chats' ? '#000' : '#888'} />
          <Text style={[s.tabText, activeTab === 'chats' && {color: '#000'}]}>Чаты</Text>
        </TouchableOpacity>
      </View>
      {activeTab === 'users' ? <UsersTab currentUserRole={role} currentUid={currentUid} /> : <ChatsTab />}
    </View>
  );
                                           }
function UsersTab({ currentUserRole, currentUid }) {
  const [users, setUsers] = useState([]);

  const fetchUsers = async () => {
    const querySnapshot = await getDocs(collection(db, "users"));
    setUsers(querySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
  };

  useEffect(() => { fetchUsers(); }, []);

  const toggleBlock = async (userId, currentStatus) => {
    await updateDoc(doc(db, "users", userId), { blocked: !currentStatus });
    fetchUsers();
  };

  const togglePlan = async (userId, currentPlan) => {
    let newPlan = 'free';
    if (currentPlan === 'free' || !currentPlan) newPlan = 'plus';
    else if (currentPlan === 'plus') newPlan = 'pro';
    else newPlan = 'free';

    await updateDoc(doc(db, "users", userId), { plan: newPlan });
    fetchUsers();
  };

  const toggleRole = async (targetUserId, targetRole) => {
    if (currentUserRole === 'admin' && targetRole === 'developer') {
      return Alert.alert('Ошибка', 'Администратор не может изменить роль разработчика.');
    }
    let newRole = 'user';
    if (targetRole === 'user') newRole = 'admin';
    else if (targetRole === 'admin') newRole = 'user';
    else if (targetRole === 'developer') newRole = 'admin';
    
    await updateDoc(doc(db, "users", targetUserId), { role: newRole });
    fetchUsers();
  };

  const canChangeRole = (targetRole, targetUid) => {
    if (targetUid === currentUid) return false;
    if (currentUserRole === 'developer') return true; 
    if (currentUserRole === 'admin' && targetRole !== 'developer') return true; 
    return false;
  };

  return (
    <ScrollView style={{ padding: 10 }}>
      {users.map((u) => (
        <View key={u.id} style={s.userCard}>
          <View style={{ flex: 1 }}>
            <Text style={s.userEmail}>
              {u.email} {u.id === currentUid ? '(Вы)' : ''} 
              {u.plan === 'pro' ? ' 👑' : u.plan === 'plus' ? ' ⭐' : ''}
            </Text>
            <Text style={s.userRole}>Роль: <Text style={{color: u.role === 'developer' ? '#6ee7b7' : u.role === 'admin' ? '#fbbf24' : '#888'}}>{u.role.toUpperCase()}</Text> | Подписка: <Text style={{color: u.plan === 'pro' ? '#a78bfa' : u.plan === 'plus' ? '#34d399' : '#888'}}>{(u.plan || 'FREE').toUpperCase()}</Text> {u.blocked ? ' | 🔴 Блок' : ''}</Text>
          </View>
          <View style={s.actionRow}>
            {u.id !== currentUid && (
              <TouchableOpacity style={[s.actionBtn, { backgroundColor: u.blocked ? '#34d399' : '#f87171' }]} onPress={() => toggleBlock(u.id, u.blocked)}>
                <Text style={s.actionText}>{u.blocked ? 'Разблокировать' : 'Блок'}</Text>
              </TouchableOpacity>
            )}
            
            <TouchableOpacity style={[s.actionBtn, { backgroundColor: u.plan === 'pro' ? '#a78bfa' : (u.plan === 'plus' ? '#34d399' : '#fbbf24'), marginLeft: 8 }]} onPress={() => togglePlan(u.id, u.plan)}>
              <Text style={s.actionText}>
                {u.plan === 'pro' ? 'Снять Pro' : u.plan === 'plus' ? 'Сделать Pro' : 'Дать Plus'}
              </Text>
            </TouchableOpacity>

            {canChangeRole(u.role, u.id) && (
              <TouchableOpacity style={[s.actionBtn, { backgroundColor: u.role === 'admin' ? '#fbbf24' : (u.role === 'developer' ? '#f87171' : '#3b82f6'), marginLeft: 8 }]} onPress={() => toggleRole(u.id, u.role)}>
                <Text style={s.actionText}>{u.role === 'user' ? 'Админ' : u.role === 'admin' ? 'Юзер' : 'Снять разраба'}</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      ))}
    </ScrollView>
  );
}

function ChatsTab() {
  const [users, setUsers] = useState([]);
  const [selectedUser, setSelectedUser] = useState(null);
  const [messages, setMessages] = useState([]);
  const [announcementText, setAnnouncementText] = useState('');
  const [isAnnouncing, setIsAnnouncing] = useState(false);

  useEffect(() => {
    const fetchUsers = async () => {
      const querySnapshot = await getDocs(collection(db, "users"));
      setUsers(querySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
    };
    fetchUsers();
  }, []);

  useEffect(() => {
    if (!selectedUser) return;
    const fetchMessages = async () => {
      try {
        const q = query(collection(db, "messages"), where("userId", "==", selectedUser.id));
        const querySnapshot = await getDocs(q);
        const msgs = querySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        msgs.sort((a, b) => {
          const dateA = a.createdAt ? a.createdAt.toMillis() : 0;
          const dateB = b.createdAt ? b.createdAt.toMillis() : 0;
          return dateB - dateA;
        });
        setMessages(msgs);
      } catch (error) {
        Alert.alert("Ошибка", error.message);
      }
    };
    fetchMessages();
  }, [selectedUser]);

  const sendAnnouncement = async () => {
    if (!announcementText.trim()) return;
    setIsAnnouncing(true);
    try {
      await addDoc(collection(db, "announcements"), { text: announcementText, createdAt: serverTimestamp() });
      Alert.alert('Успех', 'Объявление отправлено!');
      setAnnouncementText('');
    } catch (e) { Alert.alert('Ошибка', e.message); }
    setIsAnnouncing(false);
  };

  if (selectedUser) {
    return (
      <View style={{ flex: 1 }}>
        <View style={s.chatHeader}>
          <TouchableOpacity onPress={() => setSelectedUser(null)} style={{ padding: 10 }}><Ionicons name="arrow-back" size={24} color="#fff" /></TouchableOpacity>
          <Text style={s.chatHeaderTitle}>{selectedUser.email}</Text>
        </View>
        <ScrollView style={{ padding: 10 }}>
          {messages.length === 0 && <Text style={{ color: '#888', textAlign: 'center', marginTop: 20 }}>Нет сообщений</Text>}
          {messages.map((c) => (
            <View key={c.id} style={s.chatCard}>
              <Text style={s.chatMeta}>{c.model?.toUpperCase()} · {c.createdAt ? new Date(c.createdAt.toDate()).toLocaleString() : ''}</Text>
              <Text style={s.chatQ}>Q: {c.question}</Text>
              <Text style={s.chatA}>A: {c.answer}</Text>
            </View>
          ))}
        </ScrollView>
      </View>
    );
  }

  return (
    <ScrollView style={{ padding: 10 }}>
      <View style={s.announcementBox}>
        <Text style={s.announcementTitle}>Сделать объявление всем</Text>
        <TextInput style={s.announcementInput} placeholder="Текст объявления..." placeholderTextColor="#666" value={announcementText} onChangeText={setAnnouncementText} multiline />
        <TouchableOpacity style={s.announcementBtn} onPress={sendAnnouncement} disabled={isAnnouncing}>
          <Text style={s.announcementBtnText}>{isAnnouncing ? 'Отправка...' : 'Отправить всем'}</Text>
        </TouchableOpacity>
      </View>
      <Text style={{ color: '#fff', fontSize: 18, fontWeight: 'bold', marginVertical: 15 }}>Выберите пользователя:</Text>
      {users.map((u) => (
        <TouchableOpacity key={u.id} style={s.userSelectCard} onPress={() => setSelectedUser(u)}>
          <Ionicons name="person-circle-outline" size={30} color="#3b82f6" style={{marginRight: 10}} />
          <Text style={s.userSelectEmail}>{u.email}</Text>
          <Ionicons name="chevron-forward" size={20} color="#888" />
        </TouchableOpacity>
      ))}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  center: { flex: 1, backgroundColor: '#0f1115', justifyContent: 'center', alignItems: 'center', padding: 20 },
  authContainer: { flex: 1, backgroundColor: '#0f1115', justifyContent: 'center', padding: 24 },
  titleLogo: { color: '#fff', fontSize: 28, fontWeight: 'bold', textAlign: 'center', marginBottom: 8 },
  subtitle: { color: '#888', fontSize: 16, textAlign: 'center', marginBottom: 32 },
  input: { backgroundColor: '#1c1c1e', color: '#fff', padding: 16, borderRadius: 12, marginBottom: 12 },
  mainBtn: { backgroundColor: '#fff', padding: 16, borderRadius: 12, alignItems: 'center', marginTop: 8 },
  btnText: { color: '#000', fontWeight: 'bold', fontSize: 16 },
  btn: { marginTop: 20, padding: 15, backgroundColor: '#1c1c1e', borderRadius: 10 },
  container: { flex: 1, backgroundColor: '#0f1115' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: 60, paddingBottom: 15, paddingHorizontal: 20, backgroundColor: '#161a22' },
  headerTitle: { color: '#fff', fontSize: 20, fontWeight: 'bold' },
  tabs: { flexDirection: 'row', backgroundColor: '#161a22', paddingHorizontal: 10, paddingBottom: 10, gap: 10 },
  tab: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', padding: 10, borderRadius: 10, backgroundColor: '#1c1c1e', gap: 8 },
  activeTab: { backgroundColor: '#fff' },
  tabText: { color: '#888', fontWeight: 'bold' },
  userCard: { backgroundColor: '#1c1c1e', padding: 15, borderRadius: 12, marginBottom: 10, flexDirection: 'column', gap: 12 },
  userEmail: { color: '#fff', fontSize: 16, fontWeight: '600' },
  userRole: { color: '#888', fontSize: 13, marginTop: 4 },
  actionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  actionBtn: { paddingVertical: 8, paddingHorizontal: 12, borderRadius: 8 },
  actionText: { color: '#000', fontSize: 13, fontWeight: 'bold' },
  chatCard: { backgroundColor: '#1c1c1e', padding: 15, borderRadius: 12, marginBottom: 10 },
  chatMeta: { color: '#6ee7b7', fontSize: 12, marginBottom: 5 },
  chatQ: { color: '#fff', fontSize: 14, fontWeight: 'bold', marginBottom: 5 },
  chatA: { color: '#aaa', fontSize: 14, fontStyle: 'italic' },
  chatHeader: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#161a22', paddingTop: 50, paddingBottom: 15, paddingHorizontal: 10 },
  chatHeaderTitle: { color: '#fff', fontSize: 18, fontWeight: 'bold', marginLeft: 10 },
  userSelectCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#1c1c1e', padding: 15, borderRadius: 12, marginBottom: 10 },
  userSelectEmail: { color: '#fff', fontSize: 16, flex: 1 },
  announcementBox: { backgroundColor: '#1c1c1e', padding: 15, borderRadius: 12, marginBottom: 20 },
  announcementTitle: { color: '#fbbf24', fontSize: 16, fontWeight: 'bold', marginBottom: 10 },
  announcementInput: { backgroundColor: '#0f1115', color: '#fff', padding: 12, borderRadius: 8, minHeight: 80, textAlignVertical: 'top' },
  announcementBtn: { backgroundColor: '#fbbf24', padding: 12, borderRadius: 8, alignItems: 'center', marginTop: 10 },
  announcementBtnText: { color: '#000', fontWeight: 'bold' },
});
