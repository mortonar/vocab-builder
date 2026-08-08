import { StyleSheet, Text, View } from 'react-native';

export default function QuizSessionRoute() {
  return (
    <View style={styles.container}>
      <Text>Quiz session</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
